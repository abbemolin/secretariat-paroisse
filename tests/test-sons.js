// node tests/test-sons.js — sons du site : envoi des MP3 dans le dépôt des sons, liste, suppression protégée (services simulés)
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');

const fichiers = {}; let n = 0;
const fichier = (id) => ({ getId: () => id, getName: () => fichiers[id].nom, setContent(t) { fichiers[id].texte = t; }, setTrashed(v) { fichiers[id].corbeille = v; },
  getBlob: () => ({ getDataAsString: () => fichiers[id].texte, getBytes: () => [] }) });
const dossier = { createFile(nom, texte) { const id = 'f' + (++n); fichiers[id] = { nom, texte }; return fichier(id); }, createFolder() { return dossier; }, getId: () => 'dossier' };
global.DriveApp = { getFileById: (id) => { if (!fichiers[id]) throw new Error('absent'); return fichier(id); }, getFolderById: () => dossier, searchFiles: () => ({ hasNext: () => false }) };
global.Utilities = Object.assign(global.Utilities || {}, {
  base64Decode: (b) => [...Buffer.from(b, 'base64')], newBlob: (o) => ({ getDataAsString: () => Buffer.from(o).toString('utf8') }) });

// GitHub simulé : dépôt des sons en mémoire
const depot = { 'saints-d-alsace/sainte-odile.mp3': 100 };
let siteSons = null;   // contenu/sons.json publié
const appels = [];
global.UrlFetchApp = {
  fetch(url, o) {
    o = o || {}; const m = o.method || 'get', corps = o.payload ? JSON.parse(o.payload) : null;
    appels.push({ url, m, corps });
    const r = (code, d) => ({ getResponseCode: () => code, getContentText: () => (d === undefined ? '' : JSON.stringify(d)) });
    if (/\/\.nojekyll$/.test(url) && !/api\.github/.test(url)) return r(200, {});
    let x;
    if ((x = url.match(/sons-croix-glorieuse\/contents\/([^?]+)/))) {
      const c = decodeURIComponent(x[1]);
      if (m === 'get') return c in depot ? r(200, { sha: 'sha-' + c }) : r(404, {});
      if (m === 'put') { depot[c] = corps.content.length; return r(201, {}); }
    }
    if (/sons-croix-glorieuse\/git\/trees\/main/.test(url)) return r(200, { tree: Object.keys(depot).map((p) => ({ path: p, type: 'blob', size: depot[p] })) });
    if (/sons-croix-glorieuse\/git\/ref\/heads/.test(url)) return r(200, { object: { sha: 'tete' } });
    if (/sons-croix-glorieuse\/git\/commits\/tete/.test(url)) return r(200, { tree: { sha: 'a0' } });
    if (/sons-croix-glorieuse\/git\/trees$/.test(url)) { corps.tree.forEach((t) => { if (t.sha === null) delete depot[t.path]; }); return r(201, { sha: 'a1' }); }
    if (/sons-croix-glorieuse\/git\/commits$/.test(url)) return r(201, { sha: 'c1' });
    if (/sons-croix-glorieuse\/git\/refs/.test(url)) return r(200, {});
    if (/sons-croix-glorieuse$/.test(url)) return r(200, { permissions: { push: true } });
    if (/site-croix-glorieuse\/contents\/contenu\/sons\.json/.test(url)) return siteSons ? r(200, { content: Buffer.from(JSON.stringify(siteSons)).toString('base64') }) : r(404, {});
    if (/site-croix-glorieuse$/.test(url)) return r(200, { permissions: { push: true } });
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

verif(post('site.sonsFichiers', {}, tD).code === 'INTERDIT', 'diacre : pas d\'accès aux sons');
const b64 = Buffer.from('ID3 son').toString('base64');
let r = post('site.sonEnvoyer', { serie: 'saints-d-alsace', nom: 'Sainte Odile.mp3', base64: b64 }, tS);
verif(r.ok && /^saints-d-alsace\/sainte-odile-[a-z0-9]{5}\.mp3$/.test(r.data.chemin), 'même nom : un autre nom plutôt que d\'écraser (' + (r.data && r.data.chemin) + ')');
verif(r.data.src === 'https://abbemolin.github.io/sons-croix-glorieuse/' + r.data.chemin, 'adresse publique (GitHub Pages)');
const envoye = r.data.chemin;
r = post('site.sonEnvoyer', { serie: 'Contes', nom: 'Le Noël de saint Louis.MP3', base64: b64 }, tC);
verif(r.ok && r.data.chemin === 'contes/le-noel-de-saint-louis.mp3', 'nom nettoyé, sans accents');
verif(post('site.sonEnvoyer', { serie: 'x', nom: 'gros.mp3', base64: 'A'.repeat(21000000) }, tC).code === 'TROP_GROS', 'plus de 15 Mo : refusé');
r = post('site.sonsFichiers', {}, tC);
verif(r.ok && r.data.fichiers.length === 3 && r.data.fichiers.every((f) => /^https:\/\//.test(f.src)), 'liste des fichiers du dépôt des sons');

// suppression : refusée tant qu'un épisode (publié ou en brouillon) l'utilise
siteSons = { series: [{ id: 's', episodes: [{ id: 'e', src: 'https://abbemolin.github.io/sons-croix-glorieuse/saints-d-alsace/sainte-odile.mp3' }] }] };
verif(post('site.sonSupprimer', { chemin: 'saints-d-alsace/sainte-odile.mp3' }, tC).code === 'VALIDATION', 'son publié : suppression refusée');
post('site.ecrire', { chemin: 'sons', contenu: { series: [{ id: 'c', episodes: [{ id: 'x', src: 'https://abbemolin.github.io/sons-croix-glorieuse/contes/le-noel-de-saint-louis.mp3' }] }] }, titre: 'Sons' }, tC);
verif(post('site.lire', { chemin: 'sons' }, tC).ok, 'catalogue des sons : brouillon comme les pages');
verif(post('site.sonSupprimer', { chemin: 'contes/le-noel-de-saint-louis.mp3' }, tC).code === 'VALIDATION', 'son du brouillon : suppression refusée');
r = post('site.sonSupprimer', { chemin: envoye }, tC);
verif(r.ok && !(envoye in depot), 'son inutilisé : supprimé');
verif(post('site.sonSupprimer', { chemin: '../site/contenu/site.json' }, tC).code === 'VALIDATION', 'chemin hors du dépôt des sons refusé');

r = post('site.reglagesEcrire', { sons_url: 'https://sons.croix-glorieuse.org/' }, tC);
verif(r.ok && r.data.sons_url === 'https://sons.croix-glorieuse.org', 'adresse des sons modifiable (domaine propre)');
verif(post('site.sonEnvoyer', { serie: 'Contes', nom: 'autre.mp3', base64: b64 }, tC).data.src === 'https://sons.croix-glorieuse.org/contes/autre.mp3', 'nouvelle adresse utilisée');
verif(post('site.reglagesEcrire', { sons_url: 'javascript:alert(1)' }, tC).code === 'VALIDATION', 'adresse non https refusée');
r = post('site.tester', {}, tC);
verif(r.ok && /✓ Sons/.test(r.data.message), 'tester : dépôt des sons vérifié (' + (r.data && r.data.message) + ')');

console.log(`${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
