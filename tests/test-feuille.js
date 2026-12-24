// node tests/test-feuille.js — feuille de messe : brouillons partagés et paroles des chants (Drive simulé)
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'backend');
let fichier = null, lectures = 0;
global.DriveApp = Object.assign(global.DriveApp || {}, {
  getFolderById: () => ({ getFilesByName: () => { let vu = false; return { hasNext: () => !vu && fichier != null, next: () => { vu = true; lectures++; return { getBlob: () => ({ getDataAsString: () => fichier }) }; } }; } })
});
const cache = {};
global.CacheService = { getScriptCache: () => ({ get: (k) => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = String(v); }, putAll: (o) => Object.assign(cache, o), remove: (k) => { delete cache[k]; } }) };
vm.runInThisContext(fs.readdirSync(dir).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') + ';globalThis.__t={FEUILLES,ROUTES:typeof ROUTES!=="undefined"?ROUTES:null,lireFeuilleMesse_,ecrireFeuilleMesse_,chantsFeuilleMesse_,FM_GARDEES,CLES_FEUILLE};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const err = (f, re, m) => { try { f(); ko++; console.log('ÉCHEC (pas d\'erreur) :', m); } catch (e) { if (re.test(e.message)) ok++; else { ko++; console.log('ÉCHEC :', m, '→', e.message); } } };
Object.keys(T.FEUILLES).forEach(n => SS.insertSheet(n).appendRow(T.FEUILLES[n]));
global.Utilities.sleep = () => {};
const s = { nom: 'Abbé Molin' };

verif(T.CLES_FEUILLE.includes('FM_BROUILLONS'), 'brouillons rangés dans la feuille Stockage');
verif(T.lireFeuilleMesse_({ date: '2026-12-27' }).brouillon === null, 'pas de brouillon au départ');
err(() => T.lireFeuilleMesse_({ date: '27/12/2026' }), /Date invalide/, 'date mal écrite refusée');
err(() => T.ecrireFeuilleMesse_({ date: '2026-12-27' }, s), /Feuille vide/, 'feuille vide refusée');
const e = T.ecrireFeuilleMesse_({ date: '2026-12-27', feuille: { titre: 'Dimanche', chants: { entree: 'Adeste fideles p. 121' } } }, s);
verif(e.par === 'Abbé Molin' && e.le, 'enregistrée avec son auteur');
const l = T.lireFeuilleMesse_({ date: '2026-12-27' });
verif(l.brouillon.feuille.chants.entree === 'Adeste fideles p. 121' && l.dates.join() === '2026-12-27', 'relue telle quelle');
err(() => T.ecrireFeuilleMesse_({ date: '2026-12-27', feuille: { x: 'a'.repeat(250000) } }, s), /trop longue/, 'feuille démesurée refusée');
for (let i = 1; i <= T.FM_GARDEES + 2; i++) T.ecrireFeuilleMesse_({ date: '2027-01-' + String(i).padStart(2, '0'), feuille: { n: i } }, s);
const d = T.lireFeuilleMesse_({ date: '2027-01-10' }).dates;
verif(d.length === T.FM_GARDEES && d[0] === '2027-01-03' && !d.includes('2026-12-27'), 'seules les ' + T.FM_GARDEES + ' dernières sont gardées : ' + d);
verif(T.ecrireFeuilleMesse_({ date: '2027-01-10', effacer: true }, s) === null && T.lireFeuilleMesse_({ date: '2027-01-10' }).brouillon === null, 'effacement');

verif(T.chantsFeuilleMesse_().absent === true, 'fichier des chants absent : liste vide, pas d\'erreur');
fichier = JSON.stringify({ 'Chant inventé': { refrain: ['Refrain'], couplets: ['Un', 'Deux'] } });
const c = T.chantsFeuilleMesse_();
verif(c.textes['Chant inventé'].couplets.length === 2, 'paroles lues dans le Drive');
const avant = lectures; T.chantsFeuilleMesse_();
verif(lectures === avant, 'deuxième lecture servie par le cache');
Object.keys(cache).forEach(k => delete cache[k]); fichier = '{pas du json';
err(() => T.chantsFeuilleMesse_(), /illisible/, 'fichier abîmé signalé');
if (T.ROUTES) verif(['feuille.lire', 'feuille.ecrire', 'feuille.chants'].every(r => T.ROUTES[r] && T.ROUTES[r].droit === 'annonces'), 'routes réservées au droit « annonces »');

console.log(`tests/test-feuille.js : ${ok} vérifications réussies, ${ko} échec(s)`);
if (ko) process.exit(1);
