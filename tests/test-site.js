// node tests/test-site.js — tuile « Site » : brouillons, verrous, publication (services simulés)
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');

// Drive simulé : fichiers en mémoire
const fichiers = {}; let n = 0;
const fichier = (id) => ({
  getId: () => id, getName: () => fichiers[id].nom, setContent(t) { fichiers[id].texte = t; }, setTrashed(v) { fichiers[id].corbeille = v; },
  getBlob: () => ({ getDataAsString: () => fichiers[id].texte, getBytes: () => [] })
});
const dossier = { createFile(nom, texte) { const id = 'f' + (++n); fichiers[id] = { nom, texte }; return fichier(id); }, createFolder() { return dossier; }, getId: () => 'dossier' };
global.DriveApp = { getFileById: (id) => { if (!fichiers[id]) throw new Error('absent'); return fichier(id); }, getFolderById: () => dossier, searchFiles: () => ({ hasNext: () => false }) };
// GitHub simulé
const appels = [];
global.UrlFetchApp = {
  fetch(url, o) {
    appels.push({ url, methode: o.method, corps: o.payload ? JSON.parse(o.payload) : null });
    const r = (code, d) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(d) });
    if (/git\/ref\/heads/.test(url)) return r(200, { object: { sha: 'tete' } });
    if (/git\/commits\/tete/.test(url)) return r(200, { tree: { sha: 'arbre0' } });
    if (/git\/trees/.test(url)) return r(201, { sha: 'arbre1' });
    if (/git\/commits$/.test(url)) return r(201, { sha: 'nouveau' });
    if (/git\/refs\/heads/.test(url)) return r(200, {});
    if (/contents\/images/.test(url) && o.method === 'get') return r(404, {});
    if (/contents\//.test(url)) return r(201, {});
    return r(200, {});
  },
  fetchAll: (l) => l.map(() => ({ getResponseCode: () => 200 }))
};

const dir = path.join(__dirname, '..', 'backend');
vm.runInThisContext(fs.readdirSync(dir).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') +
  ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach(nom => SS.insertSheet(nom).appendRow(T.FEUILLES[nom]));
[['cure', 'cure'], ['sec', 'secretaire'], ['diac', 'diacre']].forEach(([id, role]) => T.ecrireLigne_('Utilisateurs', { id, identifiant: id, nom: 'Nom ' + id, role, sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true' }));
const jeton = (id) => post('auth.login', { identifiant: id, motdepasse: 'motdepasse' }).data.token;
const tC = jeton('cure'), tS = jeton('sec'), tD = jeton('diac');
props.DOSSIER_ID = 'racine'; props.GITHUB_CLE = 'cle';

verif(post('site.etat', {}, tD).code === 'INTERDIT', 'diacre : pas de tuile Site');
verif(post('site.etat', {}, tS).ok, 'secrétaire : tuile Site');
verif(post('site.ecrire', { chemin: '../secret', contenu: {} }, tC).code === 'VALIDATION', 'chemin refusé');

const page = { titre: 'Baptême', blocs: [{ type: 'texte', html: '<p>Bonjour</p>' }] };
let r = post('site.ecrire', { chemin: 'pages/bapteme', contenu: page, titre: 'Baptême' }, tC);
verif(r.ok, 'brouillon enregistré');
r = post('site.ecrire', { chemin: 'pages/bapteme', contenu: page }, tS);
verif(r.code === 'VERROU' && /Nom cure/.test(r.error || r.message || JSON.stringify(r)), 'verrou : la secrétaire est avertie');
r = post('site.ecrire', { chemin: 'pages/bapteme', contenu: { ...page, titre: 'Baptême d\'un enfant' }, prendre: true }, tS);
verif(r.ok, 'reprendre la main');
const etat = post('site.etat', {}, tC).data;
verif(etat.verrous['pages/bapteme'].uid === 'sec' && etat.brouillons['pages/bapteme'].par === 'sec', 'verrou et brouillon à la secrétaire');
verif(post('site.lire', { chemin: 'pages/bapteme' }, tC).data.contenu.titre === 'Baptême d\'un enfant', 'brouillon partagé : le curé lit la version de la secrétaire');

post('site.ecrire', { chemin: 'pages/ancienne', contenu: null, titre: 'Ancienne page' }, tC);
r = post('site.publier', { chemins: ['pages/bapteme', 'pages/ancienne'] }, tC);
verif(r.ok && r.data.commit === 'nouveau', 'publication : un seul envoi');
const arbre = appels.find(a => /git\/trees/.test(a.url)).corps;
verif(arbre.base_tree === 'arbre0' && arbre.tree.length === 2, 'deux fichiers dans l\'envoi');
verif(arbre.tree.find(e => e.path === 'contenu/pages/ancienne.json').sha === null, 'page supprimée');
verif(JSON.parse(arbre.tree.find(e => e.path === 'contenu/pages/bapteme.json').content).titre === 'Baptême d\'un enfant', 'contenu publié');
verif(!Object.keys(post('site.etat', {}, tC).data.brouillons).length, 'brouillons retirés après publication');
verif(SS.getSheetByName('Journal').rows.some(l => l[2] === 'Site publié'), 'publication notée au journal');

r = post('site.envoyer', { nom: 'Photo Été 2026.JPG', base64: 'AAAA' }, tC);
verif(r.ok && r.data.src === '/images/photo-ete-2026.jpg', 'photo envoyée avec un nom propre');
verif(post('site.envoyer', { nom: 'virus.exe', base64: 'AA' }, tC).code === 'VALIDATION', 'type de fichier refusé');

console.log(ko ? `${ko} échec(s), ${ok} réussite(s)` : `${ok} vérifications réussies`);
process.exit(ko ? 1 : 0);
