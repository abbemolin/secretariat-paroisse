// node tests/test-quarante-heures.js — 40 Heures : dates, heures fermées, inscriptions, désinscriptions, mails, résumé (services simulés, horloge avancée)
process.env.TZ = 'Europe/Paris';
const VraieDate = Date; let decalage = 0;
global.Date = class extends VraieDate { constructor(...a) { if (a.length) super(...a); else super(VraieDate.now() + decalage); } static now() { return VraieDate.now() + decalage; } };
const allerA = (t) => { decalage = new VraieDate(t).getTime() - VraieDate.now(); };
allerA('2027-01-10T10:00:00');
const { SS, props, cache } = require('./mocks.js');
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'backend');
// Agendas simulés : l'agenda public et celui créé pour les rendez-vous
const agendas = {}; let n = 0;
function Agenda(id) { this.id = id; this.evts = []; agendas[id] = this; }
Agenda.prototype = {
  getId() { return this.id; },
  getEvents(a, b) { return this.evts.filter((e) => e.d < b && e.f > a); },
  getEventById(id) { return this.evts.find((e) => e.id === id) || null; },
  createEvent(titre, d, f, o) {
    const cal = this, tags = {}, e = { id: 'ev' + (++n), titre, d, f, o: o || {}, jour: false, getId: () => e.id, getTitle: () => e.titre, getStartTime: () => e.d, getEndTime: () => e.f,
      isAllDayEvent: () => e.jour, getTag: (k) => tags[k] || null, setTag(k, v) { tags[k] = v; }, setTime(x, y) { e.d = x; e.f = y; }, setLocation() {}, deleteEvent() { cal.evts = cal.evts.filter((x) => x !== e); } };
    this.evts.push(e); return e;
  }
};
const pub = new Agenda('public'); let panne = false;
global.CalendarApp = { getDefaultCalendar: () => pub, getCalendarById: (id) => agendas[id] || null, createCalendar: () => { if (panne) throw new Error('panne'); return new Agenda('rdv'); } };
const declencheurs = [];
global.ScriptApp = { getProjectTriggers: () => declencheurs, newTrigger: (f) => { const t = { getHandlerFunction: () => f, timeBased: () => t, everyDays: () => t, atHour: () => t, inTimezone: () => t, create: () => { declencheurs.push(t); return t; } }; return t; } };
vm.runInThisContext(fs.readdirSync(dir).filter((f) => f.endsWith('.gs')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') +
  ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_,lignes_,quaranteHeuresMatin,entretienQh_,editionQh_,paquesQh_,heureLongueQh_,oublierLignes_};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach((x) => SS.insertSheet(x).appendRow(T.FEUILLES[x]));
const sacc = (x) => JSON.stringify({ dossiers: x, reglages: [], signer: false });
[['cure', 'cure', ''], ['sec', 'secretaire', sacc({})], ['autre', 'diacre', sacc({ bapteme: 'm' })]].forEach(([id, role, acces]) =>
  T.ecrireLigne_('Utilisateurs', { id, identifiant: id + '1', nom: id === 'cure' ? 'abbé Florent' : id, role, sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', signature: id === 'cure' ? 'cure' : '', acces }));
props.CHARTES_EQUIPE = JSON.stringify({ cure: '2027-01-09T10:00:00.000Z', sec: '2027-01-09T10:00:00.000Z', autre: '2027-01-09T10:00:00.000Z' });
const tok = (x) => post('auth.login', { identifiant: x + '1', motdepasse: 'motdepasse' }).data.token;
const C = tok('cure'), S = tok('sec'), A = tok('autre');
const H = (j, h) => new Date(`2027-02-0${j}T${String(h).padStart(2, '0')}:00:00`).toISOString();
const sansCache = () => Object.keys(cache).forEach((k) => { if (/^qh_/.test(k)) delete cache[k]; });
let quota = 100; global.MailApp.getRemainingDailyQuota = () => quota;

// ─── Dates ───
verif([[2024, '31/03'], [2025, '20/04'], [2026, '05/04'], [2027, '28/03'], [2038, '25/04']].every(([a, d]) => { const p = T.paquesQh_(a); return String(p.getDate()).padStart(2, '0') + '/0' + (p.getMonth() + 1) === d; }), 'dates de Pâques');
const E = T.editionQh_();
verif(E.annee === '2027' && E.debut.toISOString() === H(7, 20) && E.fin.toISOString() === H(9, 18) && E.cendres === '2027-02-10' && E.samedi === '2027-02-06', 'édition 2027 : 7 février 20 h → 9 février 18 h');
verif(T.heureLongueQh_(H(7, 23)) === 'dimanche 7 février 2027, de 23 h à minuit' && T.heureLongueQh_(H(8, 0)) === 'lundi 8 février 2027, de minuit à 1 h', 'heures en toutes lettres');

// ─── Accès, ouverture, heures fermées ───
verif(post('quarante.liste', {}, A).code === 'INTERDIT' && post('quarante.liste', {}, S).ok, 'secrétaire : oui ; diacre : non');
verif(post('qh.inscrire', { nom: 'Marie Klein', email: 'marie@ex.fr', heures: [H(8, 3)] }).code === 'FERME', 'fermé avant l\'ouverture');
pub.createEvent('Messe basse', new Date(H(8, 18)), new Date(new Date(H(8, 18)).getTime() + 45 * 60000));
pub.createEvent('Laudes', new Date('2027-02-09T06:40:00'), new Date('2027-02-09T07:10:00'));
pub.createEvent('Obsèques de Jean Muller', new Date(H(9, 14)), new Date(H(9, 15)));
pub.createEvent('Réunion des servants de messe', new Date(H(8, 16)), new Date(H(8, 17)));
pub.createEvent('Pas de messe', new Date(H(8, 12)), new Date(H(8, 13)));
sansCache();
let P = post('qh.public', {}).data;
verif(P.heures.length === 46 && !P.ouvert && P.heures.filter((h) => h.ferme).length === 4, '46 heures, 4 fermées (une messe, Laudes à cheval sur deux heures, obsèques) ' + JSON.stringify(P.heures.filter((h) => h.ferme)));
verif(!JSON.stringify(P).includes('Muller') && /pousser/.test(P.porte), 'aucun nom propre ; consigne de la porte affichée');
post('quarante.ouvrir', { ouvert: true }, C);
verif(declencheurs.some((t) => t.getHandlerFunction() === 'quaranteHeuresMatin') && post('qh.public', {}).data.ouvert, 'inscriptions ouvertes, tâche du matin installée');
post('quarante.heure', { heure: H(8, 18), etat: 'ouverte' }, S); post('quarante.heure', { heure: H(8, 12), etat: 'Angélus' }, S);
P = post('qh.public', {}).data;
verif(!P.heures.find((h) => h.debut === H(8, 18)).ferme && P.heures.find((h) => h.debut === H(8, 12)).ferme === 'Angélus', 'une heure rouverte, une autre fermée à la main');
post('quarante.heure', { heure: H(8, 18), etat: '' }, S);
verif(post('qh.public', {}).data.heures.find((h) => h.debut === H(8, 18)).ferme === 'Messe', 'retour à l\'agenda');

// ─── Inscriptions ───
let r = post('qh.inscrire', { nom: 'Marie Klein', email: 'Marie@ex.fr', heures: [H(8, 3), H(7, 21), H(8, 3)] });
verif(r.ok && r.data.inscrit.mail && r.data.inscrit.heures.length === 2 && !r.data.moi, 'deux heures en une fois');
verif(!JSON.stringify(r.data).match(/Marie|marie@|[a-f0-9]{32}/), 'ni nom ni lien personnel dans la réponse publique');
let m = mails.at(-1);
verif(m.to === 'marie@ex.fr' && /de 3 h à 4 h/.test(m.texte) && /pousser/.test(m.texte), 'confirmation avec les heures et la porte');
const jM = m.texte.match(/40-heures\/\?m=([a-f0-9]{32})/)[1];
post('qh.inscrire', { nom: 'Luc Klein', email: 'marie@ex.fr', heures: [H(8, 3)] });
P = post('qh.public', {}).data;
verif(P.heures.find((h) => h.debut === H(8, 3)).n === 2, 'un couple avec la même adresse compte pour deux');
verif(post('qh.inscrire', { nom: 'MARIE  KLEIN', email: 'marie@ex.fr', heures: [H(8, 3), H(8, 4)] }).ok && post('qh.public', {}).data.heures.find((h) => h.debut === H(8, 3)).n === 2, 'la même personne n\'est pas comptée deux fois');
verif(post('qh.inscrire', { nom: 'Paul Roth', telephone: '06 12 34 56 78', heures: [H(8, 3)] }).data.inscrit.mail === null && post('qh.public', {}).data.heures.find((h) => h.debut === H(8, 3)).n === 3, 'téléphone seul ; heure déjà assurée : possible');
verif(post('qh.inscrire', { nom: 'Paul', heures: [H(8, 5)] }).code === 'INVALIDE' && post('qh.inscrire', { nom: 'Paul', telephone: '12', heures: [H(8, 5)] }).code === 'INVALIDE', 'ni e-mail ni téléphone : refusé');
verif(post('qh.inscrire', { nom: 'Paul', email: 'p@ex.fr', heures: [H(8, 18)] }).code === 'FERME' && post('qh.inscrire', { nom: 'Paul', email: 'p@ex.fr', heures: ['2027-02-08T03:30:00.000Z'] }).code === 'INVALIDE' && post('qh.inscrire', { nom: 'Paul', email: 'p@ex.fr', heures: [] }).code === 'INVALIDE', 'heure fermée, inventée ou absente : refusée');

// ─── Lien personnel ───
verif(post('qh.public', { m: 'f'.repeat(32) }).code === 'LIEN', 'faux lien : refusé');
verif(post('qh.public', { m: jM }).data.moi.heures.length === 3, 'ses trois heures');
verif(post('qh.ajouter', { m: jM, heures: [H(9, 10)] }).data.moi.heures.length === 4, 'ajouter une heure');
verif(post('qh.retirer', { m: jM, heure: H(8, 4) }).data.moi.heures.length === 3 && post('qh.public', {}).data.heures.find((h) => h.debut === H(8, 4)).n === 0, 'se désinscrire d\'une heure');

// ─── Appli ───
let L = post('quarante.ajouter', { nom: 'Odile Weiss', telephone: '0388112233', heures: [H(8, 10)] }, S).data;
verif(L.adorateurs.length === 4 && L.adorateurs.some((x) => x.nom === 'Odile Weiss' && x.source === 'sec') && L.bilan.assurees === 1, 'ajout par le secrétariat ; bilan');
L = post('quarante.retirer', { id: L.adorateurs.find((x) => x.nom === 'Odile Weiss').id, heure: H(8, 10) }, S).data;
verif(L.adorateurs.length === 3, 'retrait par le secrétariat');
const av = mails.length;
verif(post('quarante.ecrire', { sujet: 'Info', corps: 'Bonjour {nom}\n{heures}', signature: 'paroisse' }, C).data.nb === 2 && mails.length === av + 2 && /Marie Klein/.test(mails[av].texte + mails[av + 1].texte), 'mail personnel à tous les inscrits avec adresse');
quota = 1;
verif(post('quarante.ecrire', { sujet: 'Info', corps: 'x', signature: 'paroisse' }, C).code === 'QUOTA', 'quota insuffisant : rien ne part');
quota = 100;

// ─── Chaque matin ───
const notif = () => T.lignes_('Notifications').filter((x) => /40 Heures/.test(x.titre));
T.quaranteHeuresMatin();
verif(notif().length === 1 && notif()[0].uid === 'cure' && /3 inscrits · \d+ heures vides/.test(notif()[0].texte), 'résumé au curé seulement');
let a0 = mails.length;
allerA('2027-02-06T08:10:00'); sansCache(); quota = 11; global.GmailApp.sendEmail = ((f) => (...x) => { quota--; return f(...x); })(global.GmailApp.sendEmail);
T.quaranteHeuresMatin();
verif(mails.length === a0 + 1 && /Rappel/.test(mails.at(-1).sujet), 'rappel le samedi ; quota presque épuisé : le reste attend');
allerA('2027-02-07T08:10:00'); quota = 100; T.quaranteHeuresMatin(); T.quaranteHeuresMatin();
verif(mails.length === a0 + 2, 'la suite le dimanche, un seul rappel par personne');

// ─── Pendant les 40 Heures ───
allerA('2027-02-08T01:30:00'); sansCache();
verif(post('qh.retirer', { m: jM, heure: H(8, 3) }).code === 'FERME' && post('qh.retirer', { m: jM, heure: H(9, 10) }).ok, 'jour même : plus de désinscription ; le lendemain : encore possible');
verif(post('qh.inscrire', { nom: 'Anne Meyer', email: 'anne@ex.fr', heures: [H(8, 1)] }).code === 'FERME' && post('qh.inscrire', { nom: 'Anne Meyer', email: 'anne@ex.fr', heures: [H(8, 2)] }).ok, 'inscription jusqu\'au début de l\'heure');

// ─── Après ───
allerA('2027-02-10T08:10:00'); sansCache(); a0 = mails.length;
T.quaranteHeuresMatin(); T.quaranteHeuresMatin();
verif(mails.length === a0 + 3 && mails.slice(a0).every((x) => /Merci/.test(x.sujet)), 'un remerciement par personne, le mercredi des Cendres');
verif(post('qh.public', {}).data.termine, 'page : 40 Heures terminées');
T.entretienQh_(); verif(T.lignes_('QuaranteHeures').length > 0, 'gardé un mois');
allerA('2027-03-15T03:00:00'); sansCache(); T.entretienQh_();
verif(T.lignes_('QuaranteHeures').length === 0 && T.editionQh_().annee === '2028' && !post('qh.public', {}).data.ouvert, 'effacé un mois après ; édition 2028 fermée');

console.log(`${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
