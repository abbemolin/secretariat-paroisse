// node tests/test-version-serveur.js — version des fichiers du serveur (serveur.version), lecture seule respectée pour les
// enregistrements au nom de lecture, règles de l'ordo rangées dans la feuille Stockage (services simulés)
process.env.TZ = 'Europe/Paris';
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'backend');
vm.runInThisContext(fs.readdirSync(dir).filter((f) => f.endsWith('.gs')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') +
  ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_,accesDuRole_,ecritMalgreNom_,estLecture_,CLES_FEUILLE};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach((x) => SS.insertSheet(x).appendRow(T.FEUILLES[x]));
const acces = (zones) => { const a = T.accesDuRole_('secretaire'); Object.assign(a, zones); return JSON.stringify(a); };
[['cure', 'cure', null], ['lecteur', 'secretaire', acces({ catechisme: 'l', cor_unum: 'l' })], ['sec', 'secretaire', acces({ catechisme: 'm', cor_unum: 'm' })]].forEach(([id, role, a]) =>
  T.ecrireLigne_('Utilisateurs', { id, identifiant: id + '1', nom: id, role, sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', acces: a || '' }));
props.CHARTES_EQUIPE = JSON.stringify({ cure: new Date().toISOString(), lecteur: new Date().toISOString(), sec: new Date().toISOString() });
const tok = (x) => post('auth.login', { identifiant: x + '1', motdepasse: 'motdepasse' }).data.token;
const C = tok('cure'), L = tok('lecteur'), S = tok('sec');

// ─── Version des fichiers ───
const attendues = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'empreintes.json'), 'utf8'));
const noms = Object.keys(attendues);
const v = post('serveur.version', { fichiers: noms.concat(['Agenda', 'PasUnFichier', '../x']) }, S);
verif(v.ok && noms.length > 0 && noms.every((n) => v.data[n] === attendues[n]), 'chaque fichier suivi donne la version attendue par l\'appli');
verif(v.data.Agenda === '' && v.data.PasUnFichier === '' && !('../x' in v.data), 'fichier sans version : vide ; nom invalide : ignoré');
verif(post('serveur.version', { fichiers: noms }).code === 'SESSION', 'réservé aux personnes connectées');
const pub = post('public.version', { fichiers: noms });
verif(pub.ok && noms.every((n) => pub.data[n] === attendues[n]), 'public.version (contrôle après l\'envoi par GitHub) : mêmes versions, sans connexion');
verif(T.estLecture_('serveur.version', {}), 'serveur.version est une lecture');

// ─── Lecture seule : les enregistrements au nom de lecture sont refusés ───
const refuse = (action, p) => { const r = post(action, p, L); return !r.ok && r.code === 'INTERDIT'; };
verif(refuse('livres.catalogue', { livres: [{ titre: 'Missel', prix: 10 }] }), 'lecture seule : catalogue des livres non modifiable');
verif(refuse('cor.equipe', { annee: '2026-2027', nom: 'Test' }), 'lecture seule : fraternité non modifiable');
verif(refuse('cor.onglets', { annee: '2026-2027' }), 'lecture seule : reprise des onglets refusée');
verif(refuse('cor.fil', { annee: '2026-2027', equipe: 'x', texte: 'Bonjour' }), 'lecture seule : pas de message dans un fil');
verif(refuse('cor.lienChef', { annee: '2026-2027', equipe: 'x', nouveau: true }), 'lecture seule : pas de nouveau lien de chef');
verif(refuse('cor.lienInscription', { annee: '2026-2027', equipe: 'x', nouveau: true }), 'lecture seule : pas de nouveau lien d\'inscription');
// la lecture reste permise (refus éventuel pour une autre raison que l'accès)
verif(post('cor.fil', { annee: '2026-2027', equipe: 'x' }, L).code !== 'INTERDIT', 'lecture seule : lire un fil reste permis');
verif(post('cor.lienChef', { annee: '2026-2027', equipe: 'x' }, L).code !== 'INTERDIT', 'lecture seule : voir le lien reste permis');
verif(post('livres.liste', {}, L).code !== 'INTERDIT', 'lecture seule : liste des livres visible');
// avec le droit de modifier : accepté
const cat = post('livres.catalogue', { livres: [{ titre: 'Missel', prix: 10 }] }, S);
verif(cat.ok, 'avec le droit de modifier : catalogue enregistré' + (cat.ok ? '' : ' — ' + cat.message));
verif(post('cor.equipe', { annee: '2026-2027', nom: 'Test' }, S).code !== 'INTERDIT', 'avec le droit de modifier : fraternité acceptée');
verif(T.ecritMalgreNom_('cor.fil', {}) === false && T.ecritMalgreNom_('cor.fil', { texte: 'x' }) === true && T.ecritMalgreNom_('dossiers.liste', {}) === false, 'ecritMalgreNom_ : seulement les enregistrements');
verif(!T.estLecture_('livres.catalogue', {}) && !T.estLecture_('cor.equipe', {}) && T.estLecture_('cor.fil', {}), 'ces enregistrements ne sont plus traités comme des lectures');

// ─── Règles de l'ordo : dans la feuille Stockage, sans limite de 9 Ko ───
verif(T.CLES_FEUILLE.indexOf('ORDO_REGLES') > -1 && T.CLES_FEUILLE.indexOf('ORDO_REGLES_HISTORIQUE') > -1, 'ORDO_REGLES et son historique sont des réglages en feuille');
props.ORDO_REGLES = JSON.stringify({ rorate: 'feries', corrections: [{ date: '2027-01-06', fete: 'Ancienne correction' }] });   // valeur d'avant, restée dans les propriétés
const avant = post('ordo.regles', {}, C);
const lire = () => post('ordo.regles', {}, C).data;
if (avant.ok) {
  verif(lire().regles.rorate === 'feries' && lire().regles.corrections.length === 1, 'la valeur restée dans les propriétés est reprise');
  verif(!('ORDO_REGLES' in props) || props.ORDO_REGLES === undefined, 'et retirée des propriétés (rangée dans Stockage)');
  const corrections = []; for (let i = 0; i < 300; i++) { const d = new Date(2027, 0, 1 + i); corrections.push({ date: d.toLocaleDateString('sv-SE'), fete: 'Fête corrigée numéro ' + i + ' — texte assez long pour dépasser la limite', note: 'Note de la paroisse ' + i }); }
  const e = post('ordo.reglesEcrire', { regles: { corrections } }, C);
  verif(e.ok, '300 corrections enregistrées' + (e.ok ? '' : ' — ' + e.message));
  const apres = lire();
  verif(apres.regles.corrections.length === 300 && JSON.stringify(apres.regles).length > 9000, 'relues en entier (plus de 9 Ko)');
  verif(!('ORDO_REGLES' in props), 'rien dans les propriétés du script');
  verif(SS.getSheetByName('Stockage').rows.some((r) => r[0] === 'ORDO_REGLES'), 'présentes dans la feuille Stockage');
} else verif(false, 'ordo.regles : ' + avant.message);

console.log(`${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
