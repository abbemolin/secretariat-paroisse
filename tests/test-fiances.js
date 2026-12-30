// node tests/test-fiances.js — mariage : ouverture du dossier (4 champs, demande du site), lien des fiancés, pièces « à vérifier », verrouillage (services simulés)
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'backend');
const fichiers = [];
const fichierDrive = (b, id) => ({ getId: () => id, getName: () => b.nom, getUrl: () => 'https://drive/' + id, getMimeType: () => b.type, getSize: () => b.getBytes().length, getBlob: () => b, isTrashed: () => false, setTrashed() {}, setSharing() {} });
const dossierDrive = () => ({ getFoldersByName: () => ({ hasNext: () => false }), createFolder: () => dossierDrive(), createFile: (b) => { fichiers.push(b); return fichierDrive(b, 'f' + (fichiers.length - 1)); } });
global.DriveApp = { getFolderById: () => dossierDrive(), getFileById: (id) => fichierDrive(fichiers[Number(String(id).slice(1))], id) };
global.Utilities.base64Decode = (s) => [...Buffer.from(s, 'base64')];
global.Utilities.newBlob = (t, type, nom) => { const octets = Array.isArray(t) ? t : [...Buffer.from(String(t))]; const b = { nom, type, getBytes: () => octets, getName: () => b.nom, setName(n) { b.nom = n; return b; } }; return b; };
global.GmailApp.getThreadById = () => null;
vm.runInThisContext(fs.readdirSync(dir).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') +
  ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_,lignes_,oublierLignes_,trouverDossier_,feuilleDemandesSite_,FORMULAIRES_ENVOI,FIANCES_CHAMPS};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach(n => SS.insertSheet(n).appendRow(T.FEUILLES[n]));
props.DOSSIER_ID = 'racine'; props.SECRET_CHEF = 'secret-de-test';
T.ecrireLigne_('Utilisateurs', { id: 'adm', identifiant: 'adm', nom: 'Admin', role: 'admin', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true' });
T.ecrireLigne_('Utilisateurs', { id: 'vic', identifiant: 'vic', nom: 'abbé Guillaume', role: 'vicaire', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: JSON.stringify({ dossiers: { mariage: 'm' }, reglages: [] }) });
T.ecrireLigne_('Utilisateurs', { id: 'sec', identifiant: 'sec', nom: 'Bertille', role: 'secretaire', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: JSON.stringify({ dossiers: { mariage: 'm', bapteme: 'm' }, reglages: [] }) });
T.ecrireLigne_('Utilisateurs', { id: 'lec', identifiant: 'lec', nom: 'Paul', role: 'diacre', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: JSON.stringify({ dossiers: { mariage: 'l' }, reglages: [] }) });
props.CHARTES_EQUIPE = JSON.stringify({ adm: new Date().toISOString(), vic: new Date().toISOString(), sec: new Date().toISOString(), lec: new Date().toISOString() });
const tok = (u) => post('auth.login', { identifiant: u, motdepasse: 'motdepasse' }).data.token;
const tokV = tok('vic'), tokS = tok('sec'), tokL = tok('lec');
const don = (id) => { T.oublierLignes_(); return JSON.parse(T.trouverDossier_(id).donnees); };
const notifs = () => { T.oublierLignes_(); return T.lignes_('Notifications'); };
const png = Buffer.from('image de test').toString('base64');

// ─── Ouverture du dossier : prénoms et noms seulement ───
let r = post('dossiers.creer', { type: 'mariage', responsable: 'vic', infos: { fiance_prenoms: 'Paul Henri', fiance_nom: 'Martin', fiancee_prenoms: 'Marie', fiancee_nom: 'Durand' } }, tokS);
const id = r.data.id;
verif(r.ok && r.data.nom === 'Marie DURAND & Paul Henri MARTIN' && r.data.fiances === null, 'dossier ouvert aux prénoms et aux noms des fiancés, sans lien');

// ─── Le formulaire complet de mariage ne s'envoie plus ───
r = post('formulaires.liste', {}, tokS);
verif(r.ok && !r.data.catalogue.some(f => f.cle === 'mariage') && r.data.catalogue.some(f => f.cle === 'bapteme'), 'mariage retiré des formulaires à envoyer');
verif(post('formulaires.envoyer', { formulaire: 'mariage', email: 'a@ex.fr', nom: 'A' }, tokS).code === 'INVALIDE', 'envoi du formulaire de mariage refusé');

// ─── Depuis une demande du site ───
T.feuilleDemandesSite_();
T.ecrireLigne_('DemandesSite', { id: 'dem1', formulaire: 'mariage', recu_le: new Date().toISOString(), nom: 'Durand', email: 'jeanne@ex.fr', telephone: '0600000000', concerne: 'Jeanne et Luc', date_souhaitee: '2027-09-04', message: '', etat: 'nouvelle' });
T.ecrireLigne_('DemandesSite', { id: 'dem2', formulaire: 'bapteme', recu_le: new Date().toISOString(), nom: 'X', email: 'x@ex.fr', telephone: '06', concerne: 'Léon', etat: 'nouvelle' });
verif(post('dossiers.creer', { type: 'mariage', demandeId: 'dem2', infos: {} }, tokS).code === 'INVALIDE', 'une demande de baptême n\'ouvre pas un dossier de mariage');
verif(post('dossiers.creer', { type: 'mariage', demandeId: 'inconnue', infos: {} }, tokS).code === 'INTROUVABLE', 'demande inconnue : rien n\'est créé');
const avant = T.lignes_('Dossiers').length;
r = post('dossiers.creer', { type: 'mariage', demandeId: 'dem1', infos: { fiance_prenoms: 'Luc', fiance_nom: 'Roy', fiancee_prenoms: 'Jeanne', fiancee_nom: 'Durand', telephone: '0600000000', email: 'jeanne@ex.fr', date_souhaitee: '2027-09-04' } }, tokS);
T.oublierLignes_();
const dem = T.lignes_('DemandesSite').find(x => x.id === 'dem1');
verif(r.ok && r.data.source === 'Demande du site' && r.data.email === 'jeanne@ex.fr' && dem.etat === 'envoye' && dem.dossier_id === r.data.id && dem.traite_par === 'Bertille', 'demande du site → dossier ouvert, demande reliée et traitée');
verif(r.data.historique.some(h => /depuis la demande du site/.test(h.texte)), 'l\'historique dit d\'où vient le dossier');
verif(post('dossiers.creer', { type: 'mariage', demandeId: 'dem1', infos: {} }, tokS).code === 'INVALIDE' && T.lignes_('Dossiers').length === avant + 1, 'une demande n\'ouvre qu\'un dossier');
verif(post('formulaires.liste', {}, tokS).data.demandes.find(x => x.id === 'dem1').dossier_id === r.data.id, 'la liste des demandes donne le dossier ouvert');

// ─── Lien des fiancés ───
verif(post('dossiers.lienFiances', { id }, tokL).code === 'INTERDIT', 'lecture seule : pas de lien');
r = post('dossiers.lienFiances', { id }, tokS);
const lien = r.data.fiances.lien, f = lien.split('f=')[1];
verif(r.ok && /\/fiances\/\?f=[a-f0-9]{32}$/.test(lien) && !r.data.fiances.verrou && !r.data.fiances.envoye_le, 'lien créé');
verif(post('dossiers.lienFiances', { id }, tokS).data.fiances.lien === lien, 'le lien ne change pas d\'une fois sur l\'autre');
verif(!!post('dossiers.lienFiances', { id, envoye: true }, tokS).data.fiances.envoye_le, 'envoi noté');
const bapt = post('dossiers.creer', { type: 'bapteme', infos: { enfant_prenoms: 'Léon', enfant_nom: 'X' } }, tokS).data.id;
verif(post('dossiers.lienFiances', { id: bapt }, tokS).code === 'INVALIDE', 'pas de lien des fiancés hors mariage');

// ─── Page publique : sans date de naissance connue, le lien s'ouvre seul ───
verif(post('public.fiances', { f: 'x' }).code === 'LIEN' && post('public.fiances', { f: 'a'.repeat(32) }).code === 'LIEN', 'lien inconnu refusé');
let v = post('public.fiances', { f });
verif(v.ok && v.data.acces && v.data.couple === 'Paul et Marie' && v.data.pretre === 'abbé Guillaume' && v.data.infos.fiance_nom === 'Martin' && !v.data.verrou, 'première visite : page ouverte, prêtre du dossier nommé');
verif(Object.keys(v.data.infos).length === Object.keys(T.FIANCES_CHAMPS).length * 2 + 3 && !('civil_date' in v.data.infos) && !('message' in v.data.infos), 'la page ne reçoit que les champs des fiancés');
verif(v.data.pieces.naissance_fiance.etat === '' && v.data.pieces.livret_famille_fiancee.plusieurs && !v.data.pieces.intention_fiance, 'pièces proposées : actes de naissance, certificat civil, livret de famille ; pas les déclarations d\'intention');
const n0 = notifs().length;
v = post('public.fiancesEcrire', { f, infos: { fiance_naissance_date: '1997-11-01', fiance_naissance_lieu: 'Strasbourg', fiance_pere: 'Bernard Martin', fiancee_celibataire: 'oui', fiancee_confirme: 'peut-être',
  fiance_bapteme_eglise: 'Saint-Martin', fiance_bapteme_cp: '68000', fiance_parents_domicile: 'Colmar', telephone: '0611223344', email: 'paul@ex.fr',
  civil_date: '2027-01-01', fiance_pp_mixte: true, fiance_attest_nom: 'Pirate', lieu_celebration: 'Ailleurs', fiance_bapteme_diocese: 'Lyon', message: 'x' },
  temoins: [{ de: 'fiance', prenoms: 'Jean', nom: 'Martin' }, { de: 'fiance', prenoms: 'Luc', nom: 'Weber' }, { de: 'fiance', prenoms: 'Pierre', nom: 'Klein' }, { de: 'fiancee', prenoms: 'Anne', nom: 'Durand' }, { de: 'autre', prenoms: '', nom: '' }] });
let i = don(id).infos;
verif(v.ok && i.fiance_naissance_date === '1997-11-01' && i.fiance_pere === 'Bernard Martin' && i.fiancee_celibataire === 'oui' && i.fiance_bapteme_eglise === 'Saint-Martin' && i.fiance_parents_domicile === 'Colmar', 'les informations entrent directement dans le dossier');
verif(i.fiancee_confirme === '' || i.fiancee_confirme === undefined, 'oui / non : autre valeur écartée');
verif(i.civil_date === undefined && i.fiance_pp_mixte === undefined && i.fiance_attest_nom === undefined && i.lieu_celebration === undefined && i.fiance_bapteme_diocese === undefined && i.message === undefined,
  'mariage civil, points particuliers, attestation, église, diocèse : pas modifiables par les fiancés');
verif(i.temoins_liste.length === 4 && i.temoins_liste.filter(t => t.de === 'fiance').length === 3, 'plus de deux témoins pour un fiancé ; ligne vide écartée');
T.oublierLignes_();
verif(T.trouverDossier_(id).email === 'paul@ex.fr' && T.trouverDossier_(id).telephone === '0611223344', 'coordonnées du dossier mises à jour');
const hist = don(id).historique.map(h => h.texte).join(' | ');
verif(/Informations modifiées par les fiancés : .*fiancé : date de naissance.*témoins/.test(hist), 'l\'historique note ce qui a changé');
let nn = notifs().slice(n0);
verif(nn.length === 1 && nn[0].uid === 'vic' && /Fiancés : informations modifiées/.test(nn[0].titre), 'le prêtre du dossier est prévenu, lui seul');
post('public.fiancesEcrire', { f, session: v.data.session, infos: { fiance_profession: 'Ingénieur' } });
verif(notifs().slice(n0).length === 1, 'pas une alerte à chaque frappe (une par heure)');
verif(post('public.fiancesEcrire', { f, session: v.data.session, infos: { email: 'pas une adresse' } }).code === 'INVALIDE', 'adresse e-mail contrôlée');
const session = v.data.session;

// ─── Une date de naissance est connue : elle est demandée ───
v = post('public.fiances', { f });
verif(v.ok && v.data.acces === false && v.data.couple === 'Paul et Marie' && v.data.infos === undefined, 'visite suivante : la date de naissance est demandée, rien n\'est montré');
verif(post('public.fiancesEcrire', { f, infos: { fiance_nom: 'Pirate' } }).code === 'ACCES' && don(id).infos.fiance_nom === 'Martin', 'sans date ni session : aucune écriture');
verif(post('public.fiancesPiece', { f, cle: 'naissance_fiance', fichier: { nom: 'a.png', type: 'image/png', base64: png } }).code === 'ACCES', 'sans date ni session : aucun dépôt');
verif(post('public.fiances', { f, naissance: '1990-01-01' }).code === 'ACCES', 'mauvaise date refusée');
v = post('public.fiances', { f, naissance: '1997-11-01' });
verif(v.ok && v.data.acces && v.data.infos.fiance_profession === 'Ingénieur' && /^\d+\.[a-f0-9]{40}$/.test(v.data.session), 'bonne date : dossier ouvert, session donnée');
verif(post('public.fiances', { f, session: v.data.session }).data.acces === true && post('public.fiances', { f, session }).data.acces === true, 'la session évite de redonner la date');
verif(post('public.fiances', { f, session: '9999999999999.' + 'a'.repeat(40) }).data.acces === false, 'fausse session refusée');
for (let k = 0; k < 8; k++) post('public.fiances', { f, naissance: '1980-01-0' + (k + 1) });
verif(post('public.fiances', { f, naissance: '1997-11-01' }).ok && post('public.fiances', { f, naissance: '1980-02-02' }).code === 'LIMITE', 'essais limités');

// ─── Pièces : « à vérifier » ───
const s2 = v.data.session, n1 = notifs().length;
verif(post('public.fiancesPiece', { f, session: s2, cle: 'intention_fiance', fichier: { nom: 'a.png', type: 'image/png', base64: png } }).code === 'INVALIDE', 'déclaration d\'intention : pas de dépôt');
verif(post('public.fiancesPiece', { f, session: s2, cle: 'naissance_fiance', fichier: { nom: 'virus.exe', type: 'application/x-msdownload', base64: png } }).code === 'INVALIDE', 'ni PDF ni photo : refusé');
v = post('public.fiancesPiece', { f, session: s2, cle: 'naissance_fiance', fichier: { nom: 'acte.png', type: 'image/png', base64: png } });
let dd = don(id);
verif(v.ok && v.data.pieces.naissance_fiance.etat === 'depose' && dd.documents.naissance_fiance.a_verifier === true && !dd.documents.naissance_fiance.recu, 'acte de naissance déposé : « à vérifier », pas « reçu »');
verif(dd.pieces.length === 1 && dd.pieces[0].fiances === 'naissance_fiance' && dd.pieces[0].a_verifier && /déposé par les fiancés/.test(dd.pieces[0].libelle) && /Acte de naissance/.test(fichiers[0].nom), 'la pièce est rangée dans le Drive du dossier');
verif(notifs().slice(n1).some(x => x.uid === 'vic' && /pièce à vérifier – Acte de naissance – fiancé/.test(x.titre)), 'le prêtre est prévenu de la pièce à vérifier');
post('public.fiancesPiece', { f, session: s2, cle: 'livret_famille_fiance', fichier: { nom: 'p1.jpg', type: 'image/jpeg', base64: png } });
v = post('public.fiancesPiece', { f, session: s2, cle: 'livret_famille_fiance', fichier: { nom: 'p2.jpg', type: 'image/jpeg', base64: png } });
dd = don(id);
verif(v.data.pieces.livret_famille_fiance.nombre === 2 && dd.pieces.filter(p => p.fiances === 'livret_famille_fiance').length === 2 && !dd.documents.livret_famille_fiance, 'livret de famille catholique : plusieurs pages, sans case de document');
// le prêtre regarde, puis coche « reçu »
r = post('dossiers.modifier', { id, documents: { ...dd.documents, naissance_fiance: { recu: true, date: new Date().toISOString() } } }, tokV);
verif(r.ok && post('public.fiances', { f, session: s2 }).data.pieces.naissance_fiance.etat === 'recu', 'coché « reçu » par le prêtre : les fiancés le voient');
post('public.fiancesPiece', { f, session: s2, cle: 'naissance_fiance', fichier: { nom: 'acte2.png', type: 'image/png', base64: png } });
verif(don(id).documents.naissance_fiance.recu === true, 'un nouveau dépôt ne retire pas « reçu »');
verif(post('dossiers.lire', { id }, tokV).data.fiances.derniere_visite !== '' && don(id).fiances.jeton === f, 'le dossier garde le lien et la dernière visite après une modification du prêtre');

// ─── Verrouillage ───
verif(post('dossiers.verrouFiances', { id, verrou: true }, tokL).code === 'INTERDIT', 'lecture seule : pas de verrouillage');
r = post('dossiers.verrouFiances', { id, verrou: true }, tokV);
verif(r.ok && r.data.fiances.verrou && r.data.fiances.verrou_par === 'abbé Guillaume', 'le prêtre verrouille les informations');
v = post('public.fiances', { f, session: s2 });
verif(v.data.verrou === true && v.data.infos.fiance_nom === 'Martin', 'verrouillé : les fiancés voient toujours leurs informations');
verif(post('public.fiancesEcrire', { f, session: s2, infos: { fiance_nom: 'Autre' } }).code === 'VERROU' && don(id).infos.fiance_nom === 'Martin', 'verrouillé : plus de modification');
verif(post('public.fiancesPiece', { f, session: s2, cle: 'civil', fichier: { nom: 'c.pdf', type: 'application/pdf', base64: png } }).ok && don(id).documents.civil.a_verifier, 'verrouillé : le dépôt des pièces reste ouvert (certificat de mariage civil)');
verif(post('public.fiancesSignaler', { f, session: s2, texte: 'ab' }).code === 'INVALIDE', 'signalement vide refusé');
const n2 = notifs().length;
v = post('public.fiancesSignaler', { f, session: s2, texte: 'Mon deuxième prénom est Henry, avec un y.' });
r = post('dossiers.lire', { id }, tokV);
verif(v.ok && v.data.signalements.length === 1 && !v.data.signalements[0].traite && r.data.fiances.signalements[0].texte.includes('Henry'), 'erreur signalée : elle arrive dans le dossier');
verif(notifs().slice(n2).some(x => x.uid === 'vic' && /erreur signalée/.test(x.titre)), 'le prêtre est prévenu de l\'erreur signalée');
r = post('dossiers.verrouFiances', { id, signalement: r.data.fiances.signalements[0].date }, tokV);
verif(r.data.fiances.signalements[0].traite_par === 'abbé Guillaume' && r.data.fiances.verrou === true && post('public.fiances', { f, session: s2 }).data.signalements[0].traite, '« Corrigé » : les fiancés le voient, le verrou reste');
verif(post('dossiers.verrouFiances', { id, verrou: false }, tokV).data.fiances.verrou === false && post('public.fiancesEcrire', { f, session: s2, infos: { fiance_profession: 'Architecte' } }).ok && don(id).infos.fiance_profession === 'Architecte', 'rouvert : les fiancés modifient de nouveau');

// ─── Sans responsable : ceux qui ont accès aux mariages ; dossier clos : lien fermé ───
const id2 = post('dossiers.creer', { type: 'mariage', infos: { fiance_prenoms: 'Marc', fiance_nom: 'A', fiancee_prenoms: 'Zoé', fiancee_nom: 'B' } }, tokS).data.id;
const f2 = post('dossiers.lienFiances', { id: id2 }, tokS).data.fiances.lien.split('f=')[1], n3 = notifs().length;
post('public.fiancesEcrire', { f: f2, infos: { fiancee_profession: 'Médecin' } });
const cibles = notifs().slice(n3).map(x => x.uid).sort().join(',');
verif(cibles === 'adm,lec,sec,vic', 'sans prêtre responsable : tous ceux qui ont accès aux mariages sont prévenus (' + cibles + ')');
post('dossiers.modifier', { id: id2, etat: 'clos' }, tokS);
verif(post('public.fiances', { f: f2 }).code === 'LIEN', 'dossier clos : le lien ne s\'ouvre plus');

console.log(ko ? ko + ' échec(s)' : 'OK ' + ok + ' vérifications');
process.exit(ko ? 1 : 0);
