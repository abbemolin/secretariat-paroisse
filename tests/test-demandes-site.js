// node tests/test-demandes-site.js — demandes courtes du site → onglet Formulaires → envoi du formulaire complet
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'backend');
const envois = []; global.GmailApp.sendEmail = (to, sujet, texte, o) => { global.mails.push({ to, sujet, texte }); envois.push({ to, sujet, texte }); };
vm.runInThisContext(fs.readdirSync(dir).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') + ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_,lignes_};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach(n => SS.insertSheet(n).appendRow(T.FEUILLES[n]));
props.DOSSIER_ID = 'racine';
T.ecrireLigne_('Utilisateurs', { id: 'cure', identifiant: 'cure', nom: 'abbé Florent', role: 'cure', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true' });
T.ecrireLigne_('Utilisateurs', { id: 'cat', identifiant: 'cat', nom: 'Paul', role: 'diacre', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: JSON.stringify({ dossiers: { catechumene: 'm' }, reglages: [] }) });
props.CHARTES_EQUIPE = JSON.stringify({ cure: new Date().toISOString(), cat: new Date().toISOString() });
const tok = post('auth.login', { identifiant: 'cure', motdepasse: 'motdepasse' }).data.token;
const tokC = post('auth.login', { identifiant: 'cat', motdepasse: 'motdepasse' }).data.token;

const bon = { formulaire: 'bapteme', nom: 'Claire Roth', email: 'Claire@Ex.fr', telephone: '06 11 22 33 44', concerne: 'Paul', date_souhaitee: 'Printemps 2027', message: 'Merci !', consentement: true, page: '/bapteme/' };
let r = post('public.demandeSite', bon);
verif(r.ok, 'demande reçue ' + (r.message || ''));
verif(T.lignes_('Dossiers').length === 0, 'aucun dossier créé');
verif(envois.length === 2 && envois[0].to === 'secretariat@croix-glorieuse.org' && /Prénom de l'enfant : Paul/.test(envois[0].texte) && /Téléphone : 06 11 22 33 44/.test(envois[0].texte) && /Date souhaitée : Printemps 2027/.test(envois[0].texte), 'e-mail détaillé au secrétariat');
verif(envois.length === 2 && envois[1].to === 'claire@ex.fr' && /bien reçu votre demande de baptême pour Paul/.test(envois[1].texte), 'accusé de réception au demandeur');
verif(T.lignes_('Notifications').some(n => n.uid === 'cure' && /Nouvelle demande du site : Demande de baptême/.test(n.titre) && n.lien === '#/formulaires'), 'le curé est prévenu');
verif(!T.lignes_('Notifications').some(n => n.uid === 'cat'), 'pas de notification sans accès aux baptêmes');
verif(!post('public.demandeSite', { ...bon, concerne: '' }).ok, 'prénom de l\'enfant obligatoire');
verif(!post('public.demandeSite', { ...bon, telephone: '' }).ok, 'téléphone obligatoire');
verif(!post('public.demandeSite', { ...bon, consentement: false }).ok, 'consentement obligatoire');
verif(!post('public.demandeSite', { ...bon, formulaire: 'parrainage' }).ok, 'pas de certificat par le site');
verif(post('public.demandeSite', { ...bon, site_web: 'x' }).ok && T.lignes_('DemandesSite').length === 1, 'pot de miel : ignorée');
verif(post('public.demandeSite', { formulaire: 'catechumene', nom: 'Jean Adulte', email: 'j@ex.fr', telephone: '07', consentement: true, concerne: 'ignoré', date_souhaitee: 'ignorée' }).ok, 'baptême adulte : sans prénom concerné');

let L = post('formulaires.liste', {}, tok).data;
const d = L.demandes.find(x => x.formulaire === 'bapteme');
verif(L.demandes.length === 2 && d.etat === 'nouvelle' && d.email === 'claire@ex.fr' && d.concerne === 'Paul' && d.date_souhaitee === 'Printemps 2027' && d.libelle_concerne === 'Prénom de l\'enfant', 'liste des demandes');
verif(L.demandes.find(x => x.formulaire === 'catechumene').concerne === '' && L.demandes.find(x => x.formulaire === 'catechumene').date_souhaitee === '', 'champs inutiles non gardés');
verif(post('formulaires.liste', {}, tokC).data.demandes.every(x => x.formulaire === 'catechumene'), 'chacun voit les demandes de ses sortes de dossiers');

envois.length = 0;
L = post('formulaires.envoyer', { formulaire: 'bapteme', email: d.email, nom: d.nom, demande_id: d.id }, tok).data;
const d2 = L.demandes.find(x => x.id === d.id);
verif(envois.length === 1 && envois[0].to === 'claire@ex.fr' && /demande-bapteme\/\?e=/.test(envois[0].texte), 'formulaire complet envoyé');
verif(d2.etat === 'envoye' && d2.envoi && d2.envoi.envoye_le && !d2.envoi.rempli_le && d2.traite_par === 'abbé Florent', 'demande marquée « envoyé »');

const c = L.demandes.find(x => x.formulaire === 'catechumene');
verif(post('formulaires.classerDemande', { id: c.id }, tokC).data.demandes.find(x => x.id === c.id).etat === 'ecartee', 'écarter');
verif(post('formulaires.classerDemande', { id: c.id, remettre: true }, tokC).data.demandes.find(x => x.id === c.id).etat === 'nouvelle', 'remettre');
verif(post('formulaires.classerDemande', { id: d.id }, tokC).code === 'INTERDIT', 'pas d\'action sans accès');

// Cor Unum : la demande devient une fiche
T.ecrireLigne_('Utilisateurs', { id: 'sec2', identifiant: 'sec2', nom: 'Marie', role: 'secretaire', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: JSON.stringify({ dossiers: { bapteme: 'm' }, reglages: [] }) });
props.CHARTES_EQUIPE = JSON.stringify({ cure: new Date().toISOString(), cat: new Date().toISOString(), sec2: new Date().toISOString() });
const tokS2 = post('auth.login', { identifiant: 'sec2', motdepasse: 'motdepasse' }).data.token;
verif(!post('public.demandeSite', { formulaire: 'cor_unum', nom: 'Durand', email: 'd@ex.fr', telephone: '06', consentement: true }).ok, 'Cor Unum : prénom obligatoire');
r = post('public.demandeSite', { formulaire: 'cor_unum', prenoms: 'Luc', nom: 'Durand', email: 'luc@ex.fr', telephone: '06 12', role: 'chef', profil: 'Recommençant', situation: 'En couple', message: 'Quartier Neudorf', consentement: true, page: '/cor-unum/' });
verif(r.ok, 'Cor Unum : demande reçue ' + (r.message || ''));
L = post('formulaires.liste', {}, tok).data;
const cu = L.demandes.find(x => x.formulaire === 'cor_unum');
verif(cu && cu.formulaire_nom === 'Cor Unum : chef de fraternité' && cu.details.prenoms === 'Luc' && cu.details.profil === 'Recommençant' && cu.details.situation === 'En couple', 'Cor Unum : dans la liste avec les détails');
verif(!post('formulaires.liste', {}, tokS2).data.demandes.some(x => x.formulaire === 'cor_unum'), 'Cor Unum : invisible sans accès Cor Unum');
verif(post('formulaires.demandeCor', { id: cu.id }, tokS2).code === 'INTERDIT', 'Cor Unum : pas de fiche sans accès');
L = post('formulaires.demandeCor', { id: cu.id }, tok).data;
const fiche = T.lignes_('CorUnum').find(x => x.email === 'luc@ex.fr');
verif(fiche && fiche.prenoms === 'Luc' && fiche.nom === 'Durand' && fiche.chef_possible === 'Oui' && JSON.parse(fiche.profils)[0] === 'Recommençant' && fiche.situation === 'En couple' && /Neudorf/.test(fiche.note) && fiche.statut === 'actif', 'Cor Unum : fiche créée');
verif(L.demandes.find(x => x.id === cu.id).etat === 'envoye' && L.demandes.find(x => x.id === cu.id).cor_id === fiche.id, 'Cor Unum : demande traitée et reliée');
verif(!post('formulaires.demandeCor', { id: cu.id }, tok).ok, 'Cor Unum : pas de doublon');
console.log(`${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
