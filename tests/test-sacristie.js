// node tests/test-sacristie.js — écran de la sacristie (clé CLE_SACRISTIE, services simulés)
const { SS, props } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'backend');
const jour = (n) => { const d = new Date(Date.now() + n * 86400000); return d.toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 10); };
// Agenda : messes à J+0 (23:59, encore à venir), J+3 (08:00 et 18:30), J+5 ; une conférence à J+3
const ev = (n, h, titre, id) => { const d = new Date(jour(n) + 'T' + h + ':00+01:00'); return { getId: () => id + '@google.com', getTitle: () => titre, isAllDayEvent: () => false, getStartTime: () => d, getEndTime: () => new Date(+d + 3600000), isRecurringEvent: () => false }; };
global.CalendarApp = { getDefaultCalendar: () => ({ getEvents: () => [ev(0, '23:59', 'Messe lue', 'a0'), ev(3, '08:00', 'Messe lue', 'a1'), ev(3, '18:30', 'Grand-Messe', 'a2'), ev(3, '20:00', 'Conférence', 'a3'), ev(5, '18:30', 'Messe chantée', 'a4')] }) };
global.Utilities.formatDate = (d, tz, f) => { const s = new Date(d).toLocaleString('sv-SE', { timeZone: tz === 'UTC' ? 'UTC' : 'Europe/Paris' }); if (f === 'yyyy-MM-dd') return s.slice(0, 10); if (f === 'HH:mm') return s.slice(11, 16); if (f === "yyyy-MM-dd'T'HH:mm:ssXXX") return s.replace(' ', 'T') + '+01:00'; return s; };
global.Utilities.getUuid = () => '1234-5678';
const base = [
  { id: 1, nom_donateur: 'Jean Secret', email_donateur: 'jean@ex.fr', nom_intention: 'Pierre', type_intention: 'Défunt', date_messe: jour(0), heure_messe: '23:59', statut: 'valide', google_event_id: 'g1' },
  { id: 2, nom_donateur: 'Marie', email_donateur: 'm@ex.fr', nom_intention: 'Ancienne', type_intention: 'Vivant', date_messe: jour(-10), heure_messe: '18:30', statut: 'valide', google_event_id: 'g2' },
  { id: 3, nom_donateur: 'Paul', email_donateur: 'p@ex.fr', nom_intention: 'En attente', type_intention: 'Vivant', date_messe: jour(5), heure_messe: '18:30', statut: 'en_attente', google_event_id: 'g3' }
];
const filtre = (url) => base.filter((i) => {
  const q = decodeURIComponent(url.split('?')[1] || '');
  for (const [, ch, op, v] of q.matchAll(/(\w+)=(eq|neq|gte|lte|in)\.([^&]*)/g)) {
    const x = String(i[ch] == null ? '' : i[ch]);
    if (op === 'eq' && x !== v) return false;
    if (op === 'neq' && x === v) return false;
    if (op === 'gte' && x < v) return false;
    if (op === 'lte' && x > v) return false;
    if (op === 'in' && !v.replace(/[()]/g, '').split(',').includes(x)) return false;
  }
  return true;
});
global.UrlFetchApp.fetch = function (url, o) {
  o = o || {}; const rep = (c, x) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(x) });
  if (!/intentions/.test(url)) return rep(200, []);
  if (o.method === 'post') { const l = [].concat(JSON.parse(o.payload)).map((x, k) => ({ id: 100 + base.length + k, ...x })); base.push(...l); return rep(201, l); }
  if (o.method === 'patch') { const l = filtre(url); l.forEach((i) => Object.assign(i, JSON.parse(o.payload))); return rep(200, l); }
  return rep(200, filtre(url));
};
vm.runInThisContext(fs.readdirSync(dir).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') + ';globalThis.__t={FEUILLES,actionSacristie_,creerCleSacristie,doPost};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const err = (f, re, m) => { try { f(); ko++; console.log('ÉCHEC (pas d\'erreur) :', m); } catch (e) { if (re.test(e.message)) ok++; else { ko++; console.log('ÉCHEC :', m, '→', e.message); } } };
Object.keys(T.FEUILLES).forEach(n => SS.insertSheet(n).appendRow(T.FEUILLES[n]));
global.Utilities.sleep = () => {};

err(() => T.actionSacristie_('sacristie.etat', { cle: 'x' }), /Clé invalide/, 'sans clé enregistrée : refusé');
const cle = T.creerCleSacristie();
verif(cle === '12345678', 'clé créée et rangée');
err(() => T.actionSacristie_('sacristie.etat', { cle: 'mauvaise' }), /Clé invalide/, 'mauvaise clé refusée');
const A = (action, payload) => T.actionSacristie_(action, { cle, payload });

// État
const e = A('sacristie.etat');
verif(e.messes.map(m => m.heure).join() === '23:59,08:00,18:30,18:30', 'messes de l\'agenda seulement (pas la conférence) : ' + e.messes.map(m => m.heure));
verif(e.intentions.length === 1 && e.intentions[0].texte === 'Pierre', 'intentions validées à partir d\'aujourd\'hui');
verif(!JSON.stringify(e).includes('Jean Secret') && !JSON.stringify(e).includes('@ex.fr'), 'jamais le nom ni l\'adresse du donateur');
verif(e.libres.map(m => m.date + ' ' + m.heure).join() === jour(3) + ' 08:00,' + jour(3) + ' 18:30', 'libres : ni la messe prise, ni celle en attente');
verif(e.pretres.map(p => p.nom).join() === 'Abbé Molin,Abbé Le Gall,Autre prêtre', 'prêtres proposés');
// Réponse par doPost (avec la clé à la racine de la requête)
const rep = JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action: 'sacristie.etat', cle }) } }).t);
verif(rep.ok === true && rep.data && rep.data.intentions, 'route sacristie.etat dans doPost, sans session');

// J'ai célébré
const c = A('sacristie.celebrer', { id: 1, celebrant: 'legall' });
verif(c.celebrant === 'legall' && base[0].celebre_le, 'J\'ai célébré : abbé Le Gall');
const c2 = A('sacristie.celebrer', { id: 1, celebrant: '' });
verif(!c2.celebrant && base[0].celebre_le === null, 'annulation dans les 10 secondes');
err(() => A('sacristie.celebrer', { id: 1, celebrant: 'pirate' }), /Prêtre inconnu/, 'prêtre inconnu refusé');
err(() => A('sacristie.celebrer', { id: 2, celebrant: 'molin' }), /ne peut pas/, 'intention trop ancienne refusée');
err(() => A('sacristie.celebrer', { id: 3, celebrant: 'molin' }), /ne peut pas/, 'intention en attente refusée');

// Nouvelle intention
const n = A('sacristie.ajouter', { date: jour(3), heure: '08:00', type: 'Vivant', texte: '  Famille   Martin ' });
verif(n.texte === 'Famille Martin' && n.type === 'Vivant' && !n.privee, 'nouvelle intention validée');
const ligne = base.find(i => i.nom_intention === 'Famille Martin');
verif(ligne.statut === 'valide' && ligne.nom_donateur === 'Sacristie' && ligne.email_donateur === 'non@renseigne.fr', 'donateur « Sacristie », sans adresse (pas de mail)');
err(() => A('sacristie.ajouter', { date: jour(3), heure: '08:00', type: 'Vivant', texte: 'Autre' }), /déjà pris/, 'messe déjà prise refusée');
err(() => A('sacristie.ajouter', { date: jour(5), heure: '18:30', type: 'Vivant', texte: 'Autre' }), /attente/, 'messe avec une demande en attente refusée');
err(() => A('sacristie.ajouter', { date: jour(3), heure: '20:00', type: 'Vivant', texte: 'Autre' }), /Pas de messe/, 'une conférence n\'est pas une messe');
err(() => A('sacristie.ajouter', { date: jour(3), heure: '18:30', type: 'Vivant', texte: '  ' }), /intention/, 'texte obligatoire');
verif(A('sacristie.etat').libres.length === 1, 'la messe prise disparaît des libres');

// Messe privée
const pv = A('sacristie.privee', { date: jour(-1), heure: '07:30', type: 'Action de grâce', texte: 'Pour un anniversaire', celebrant: 'molin' });
verif(pv.privee && pv.celebrant === 'molin' && pv.celebre_le && pv.type === 'Action de grâce', 'messe privée déclarée célébrée');
verif(/^prive_/.test(base.find(i => i.nom_intention === 'Pour un anniversaire').google_event_id), 'identifiant prive_ comme AppMesse');
err(() => A('sacristie.privee', { date: jour(1), heure: '07:30', type: 'Défunt', texte: 'X', celebrant: 'molin' }), /Date invalide/, 'pas de messe privée dans le futur');
err(() => A('sacristie.privee', { date: jour(-1), heure: '07:30', type: 'Défunt', texte: 'X', celebrant: '' }), /Prêtre inconnu/, 'prêtre obligatoire');
err(() => A('sacristie.inconnue', {}), /Action inconnue/, 'action inconnue');

// Calendrier du mois
const moisCourant = jour(0).slice(0, 7);
const cm = A('sacristie.mois', { mois: moisCourant });
verif(Array.isArray(cm.evenements) && cm.evenements.every(e => e.date.slice(0, 7) === moisCourant) && Array.isArray(cm.intentions), 'calendrier du mois : événements du mois et messes avec intention');
verif(cm.evenements.some(e => e.type === 'messe'), 'les messes sont reconnues dans le calendrier');
verif(!JSON.stringify(cm).includes('nom_donateur'), 'calendrier sans donateur');
err(() => A('sacristie.mois', { mois: '2026-13-01' }), /Mois invalide/, 'mois invalide refusé');
err(() => A('sacristie.mois', { mois: '2040-01' }), /hors de la période/, 'mois trop lointain refusé');

// Rapport de la tablette (surveillance)
A('sacristie.etat', { rapport: { batterie: 83.6, charge: true, veille: true, version: 'index-x.js' } });
const rp = sacRapportLire_();
verif(rp.rapport.batterie === 84 && rp.rapport.charge === true && rp.rapport.veille === true && !rp.horsLigne, 'rapport de la tablette enregistré, en ligne');
// Hier : intentions envoyées pour le rappel des messes non déclarées
verif(typeof A('sacristie.etat').intentions !== 'undefined', 'état toujours lisible avec le rapport');

console.log('tests/test-sacristie.js : ' + ok + ' vérifications réussies, ' + ko + ' échec(s)');
if (ko) process.exit(1);
