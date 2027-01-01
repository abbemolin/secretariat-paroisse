// node outils/maj-verification.js — à lancer après toute modification d'un fichier du serveur (backend/*.gs).
//   1. Version de chaque fichier : un fichier modifié depuis l'état de départ (outils/empreintes-depart.json) reçoit à sa
//      dernière ligne « var EMPREINTE_<Nom> = '…' » (empreinte de son contenu). Le serveur donne ces valeurs à l'appli
//      (action serveur.version), qui les compare à app/src/empreintes.json et affiche les fichiers à coller.
//   2. Liste FICHIERS_ATTENDUS de backend/Verification.gs (fichiers présents et entiers).
// node outils/maj-verification.js --verifier : ne change rien, échoue si quelque chose n'est pas à jour (tests).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const dir = path.join(__dirname, '..', 'backend'), cible = path.join(dir, 'Verification.gs');
const fDepart = path.join(__dirname, 'empreintes-depart.json'), fAppli = path.join(__dirname, '..', 'app', 'src', 'empreintes.json');
const verifier = process.argv.includes('--verifier');
const MARQUE = /\n?var EMPREINTE_[A-Za-z0-9]+ = '[0-9a-f]*';[^\n]*\n?$/;
const sansMarque = (t) => t.replace(MARQUE, '\n').replace(/\n+$/, '\n');
// Empreinte insensible aux fins de ligne et aux espaces de fin (le collage dans l'éditeur peut les changer)
const empreinte = (t) => crypto.createHash('sha256').update(sansMarque(t).replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim()).digest('hex').slice(0, 10);
const nomDe = (f) => f.replace(/\.gs$/, '');
const depart = JSON.parse(fs.readFileSync(fDepart, 'utf8'));
let aJour = true;
const ecrire = (f, t) => { if (fs.readFileSync(f, 'utf8') === t) return; aJour = false; if (!verifier) fs.writeFileSync(f, t); else console.log('PAS À JOUR :', path.relative(path.join(__dirname, '..'), f)); };
const attendues = {};
function marquer(f) {
  const p = path.join(dir, f), t = fs.readFileSync(p, 'utf8'), e = empreinte(t);
  if (depart[f] === e) { ecrire(p, sansMarque(t)); return; }   // inchangé depuis le départ : pas de marque
  attendues[nomDe(f)] = e;
  ecrire(p, sansMarque(t) + `var EMPREINTE_${nomDe(f)} = '${e}';   // version de ce fichier, écrite par outils/maj-verification.js : ne pas modifier\n`);
}
const fichiers = fs.readdirSync(dir).filter((f) => f.endsWith('.gs') && f !== 'Verification.gs').sort();
fichiers.forEach(marquer);

// Verification.gs : liste des fichiers attendus, puis sa propre version
const lignes = fichiers.map((f) => {
  const t = fs.readFileSync(path.join(dir, f), 'utf8'), fns = [...t.matchAll(/^function ([A-Za-z0-9_]+)\s*\(/gm)].map((m) => m[1]);
  return fns.length ? `    '${f}': ['${fns[0]}', '${fns[fns.length - 1]}', ${t.split('\n').length - (t.endsWith('\n') ? 1 : 0)}]` : null;
}).filter(Boolean);
ecrire(cible, fs.readFileSync(cible, 'utf8').replace(/var FICHIERS_ATTENDUS = \{[\s\S]*?\n\};/, 'var FICHIERS_ATTENDUS = {\n' + lignes.join(',\n') + '\n};'));
marquer('Verification.gs');
ecrire(fAppli, JSON.stringify(attendues, null, 1) + '\n');

if (verifier) { console.log(aJour ? 'Tout est à jour.' : 'Lancer : node outils/maj-verification.js'); process.exit(aJour ? 0 : 1); }
console.log('Verification.gs : ' + lignes.length + ' fichiers ; fichiers à version suivie : ' + (Object.keys(attendues).join(', ') || 'aucun'));
