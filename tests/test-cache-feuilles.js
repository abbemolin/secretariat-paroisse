// node tests/test-cache-feuilles.js — copies des feuilles entre deux appels (lectures), invalidées par tout enregistrement
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'backend');
vm.runInThisContext(fs.readdirSync(dir).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') + ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_,lignes_,oublierLignes_};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach(n => SS.insertSheet(n).appendRow(T.FEUILLES[n]));
props.DOSSIER_ID = 'racine';
T.ecrireLigne_('Utilisateurs', { id: 'cure', identifiant: 'cure', nom: 'abbé Florent', role: 'admin', sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true' });
props.CHARTES_EQUIPE = JSON.stringify({ cure: new Date().toISOString() });
const tok = post('auth.login', { identifiant: 'cure', motdepasse: 'motdepasse' }).data.token;

let r = post('app.init', {}, tok);
verif(r.ok && typeof r.ms === 'number', 'durée côté serveur renvoyée');
r = post('app.init', {}, tok);
verif(r.ok && r.lect && Object.keys(r.lect).some(k => /\(copie\)/.test(k)), 'deuxième lecture servie par la copie : ' + JSON.stringify(r.lect));
// la copie garde les dates (lecture → copie → relecture)
const f = SS.getSheetByName('Journal'); f.appendRow([new Date('2026-12-09T10:00:00Z'), 'x', 'essai', '']); T.oublierLignes_('Journal');
global.CACHE_FEUILLES_ = true; global.VALEURS_ = {}; global.LECTURES_MS_ = {};
const avant = JSON.stringify(T.lignes_('Journal'));
global.VALEURS_ = {}; global.LECTURES_MS_ = {};
const apresCopie = JSON.stringify(T.lignes_('Journal'));
verif(global.LECTURES_MS_['Journal (copie)'] !== undefined, 'journal relu depuis la copie');
verif(avant === apresCopie && avant.includes('2026-12-09'), 'dates identiques après la copie');
global.CACHE_FEUILLES_ = false;
// un enregistrement rend la copie caduque
const n1 = post('utilisateurs.liste', {}, tok).data.length;
T.ecrireLigne_('Utilisateurs', { id: 'vic', identifiant: 'vic', nom: 'abbé Paul', role: 'vicaire', sel: 's', hash: 'h', actif: 'true' });
const n2 = post('utilisateurs.liste', {}, tok).data.length;
verif(n2 === n1 + 1, 'après une écriture, la liste est à jour (' + n1 + ' → ' + n2 + ')');
// écriture sur une ligne qui a bougé : la bonne ligne est retrouvée par l'identifiant
const u = T.lignes_('Utilisateurs').find(x => x.id === 'vic');
SS.getSheetByName('Utilisateurs').deleteRow(2); T.oublierLignes_('Utilisateurs');   // la ligne du curé disparaît, « vic » remonte
T.ecrireLigne_('Utilisateurs', { ...u, nom: 'abbé Paul M.' });
const apres = T.lignes_('Utilisateurs');
verif(apres.length === 1 && apres[0].id === 'vic' && apres[0].nom === 'abbé Paul M.', 'écriture sur une ligne déplacée : bonne ligne modifiée');
console.log(`${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
