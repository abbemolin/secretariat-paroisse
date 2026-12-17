// node tests/test-rendez-vous.js — rendez-vous avec le curé : plages, réservation en ligne, déplacement, annulation, rappels (services simulés)
process.env.TZ = 'Europe/Paris';
const { SS, props } = require('./mocks.js');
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
  ';globalThis.__t={doPost,FEUILLES,hacher_,ecrireLigne_,lignes_,rappelerRendezVous,entretienRdv_,oublierLignes_,quandRdv_};');
const T = globalThis.__t;
let ok = 0, ko = 0; const verif = (c, m) => { if (c) ok++; else { ko++; console.log('ÉCHEC :', m); } };
const post = (action, payload, token) => JSON.parse(T.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).t);
Object.keys(T.FEUILLES).forEach((x) => SS.insertSheet(x).appendRow(T.FEUILLES[x]));
const sacc = (x) => JSON.stringify({ dossiers: x, reglages: [], signer: false });
[['cure', 'cure', ''], ['sec', 'secretaire', sacc({ premiere_communion: 'l' })], ['autre', 'diacre', sacc({ bapteme: 'm' })]].forEach(([id, role, acces]) =>
  T.ecrireLigne_('Utilisateurs', { id, identifiant: id + '1', nom: id === 'cure' ? 'abbé Florent' : id, role, sel: 's', hash: T.hacher_('motdepasse', 's'), actif: 'true', signature: id === 'cure' ? 'cure' : '', acces }));
props.CHARTES_EQUIPE = JSON.stringify({ cure: new Date().toISOString(), sec: new Date().toISOString(), autre: new Date().toISOString() });
const tok = (x) => post('auth.login', { identifiant: x + '1', motdepasse: 'motdepasse' }).data.token;
const C = tok('cure'), S = tok('sec'), A = tok('autre');
const jour = (k) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + k); return d.toLocaleDateString('sv-SE'); };
const inst = (k, h) => new Date(jour(k) + 'T' + h + ':00').toISOString();
const q = (u) => Object.fromEntries(new URL(u).searchParams);
const dossier = (id) => { const d = T.lignes_('Dossiers').find((x) => x.id === id); return Object.assign({ ligne: d }, JSON.parse(d.donnees)); };
const nouveau = (p, nom, email) => post('dossiers.creer', { type: 'premiere_communion', infos: { enfant_prenoms: p, enfant_nom: nom, email, telephone: '0600', pere_prenom: 'Marc', pere_nom: nom } }, C).data;

// ─── Avant la mise en service : la page Google reste utilisée ───
const googl = post('public.infos', { type: 'premiere_communion' }).data.rdv;
verif(/calendar\.app\.google/.test(googl.url) && googl.integre, 'page Google conservée tant que la réservation n\'est pas en service');
verif(post('rdv.public', {}).code === 'LIEN' && post('rdv.public', { c: '' }).code === 'LIEN', 'sans lien valable : refusé (aucune clé encore créée)');

// ─── Plages et droits ───
verif(post('rendezvous.liste', {}, A).code === 'INTERDIT', 'sans accès aux premières communions : refusé');
verif(post('rendezvous.liste', {}, S).ok && post('rendezvous.ajouterPlage', { date: jour(3), debut: '17:00', fin: '18:00' }, S).code === 'INTERDIT', 'lecture seule : voit, ne modifie pas');
verif(post('rendezvous.ajouterPlage', { date: jour(0), debut: '17:00', fin: '18:00' }, C).code === 'INVALIDE', 'pas de plage pour aujourd\'hui');
verif(post('rendezvous.ajouterPlage', { date: jour(3), debut: '18:00', fin: '17:00' }, C).code === 'INVALIDE', 'fin avant le début : refusé');
pub.createEvent('Chapelet', new Date(inst(3, '17:30')), new Date(inst(3, '17:50')));
pub.createEvent('Pas de messe', new Date(inst(3, '17:00')), new Date(inst(3, '17:15')));
const L = post('rendezvous.ajouterPlage', { date: jour(3), debut: '17:00', fin: '18:10' }, C).data;
verif(L.plages[0].creneaux.length === 4 && L.plages[0].creneaux.map((c) => c.etat).join() === 'libre,libre,occupe,occupe', 'créneaux de 15 min ; occupés pendant l\'agenda public, « Pas de messe » ignoré ' + JSON.stringify(L.plages[0].creneaux.map((c) => c.etat)));
verif(post('rendezvous.ajouterPlage', { date: jour(3), debut: '18:00', fin: '19:00' }, C).code === 'INVALIDE', 'plages qui se chevauchent : refusé');
const M = post('rendezvous.ajouterPlage', { date: jour(1), debut: '10:00', fin: '10:30', malgre_agenda: true }, C).data;
pub.createEvent('Adoration', new Date(inst(1, '09:00')), new Date(inst(1, '12:00')));
verif(post('rendezvous.liste', {}, C).data.plages[0].creneaux.every((c) => c.etat === 'libre'), 'plage « proposer quand même » : libre malgré l\'agenda public');
verif(declencheurs.filter((t) => t.getHandlerFunction() === 'rappelerRendezVous').length === 1, 'une seule tâche de rappel');

// ─── Mise en service ───
const R = post('rendezvous.regler', { actif: true }, C).data, commun = q(R.lien);
verif(R.reglages.actif && agendas.rdv, 'en service : agenda à part créé');
verif(post('public.infos', { type: 'premiere_communion' }).data.rdv.url === R.lien && !post('public.infos', { type: 'premiere_communion' }).data.rdv.integre, 'formulaires : lien de la paroisse à la place de Google');
verif(post('app.init', {}, C).data.reglages.url_rdv_paroisse === R.lien, 'mails : lien de la paroisse');
post('reglages.ecrire', { paroisse: 'X' }, C);

// ─── Réservation par le lien personnel ───
const dH = nouveau('Hugo', 'Weber', 'weber@ex.fr');
const invit = post('rendezvous.inviter', { ids: [dH.id], sujet: 'Rendez-vous de {prenom}', corps: 'Bonjour {prenom}\n[Bouton : Prendre rendez-vous avec Monsieur le Curé]', signature: 'paroisse' }, C);
const mInv = mails.at(-1), perso = q(mInv.texte.match(/https:\/\/\S+rendez-vous\/\?d=\S+/)[0]);
verif(invit.data.nb === 1 && mInv.to === 'weber@ex.fr' && mInv.sujet === 'Rendez-vous de Hugo', 'invitation personnelle envoyée');
verif(post('rdv.public', { d: perso.d, k: 'faux' }).code === 'LIEN', 'signature fausse : refusé');
let E = post('rdv.public', perso).data;
verif(E.prerempli.enfant_nom === 'Weber' && E.prerempli.contact_nom === 'Marc Weber' && E.creneaux.length === 4 && !JSON.stringify(E).includes('Chapelet'), 'page déjà remplie ; seulement les créneaux libres, sans rien de l\'agenda');
const inf = { contact_nom: 'Marc Weber', email: 'weber@ex.fr', telephone: '0600', enfant_prenoms: 'Pirate', enfant_nom: 'Autre' };
verif(post('rdv.reserver', Object.assign({ debut: inst(3, '17:30'), infos: inf }, perso)).code === 'PRIS', 'créneau occupé : refusé');
verif(post('rdv.reserver', Object.assign({ debut: inst(3, '17:05'), infos: inf }, perso)).code === 'PRIS', 'heure inventée : refusée');
let r = post('rdv.reserver', Object.assign({ debut: inst(3, '17:00'), infos: inf }, perso));
verif(r.ok && r.data.mail && r.data.rdv.enfant === 'Hugo', 'réservé tout de suite ; l\'enfant est celui du dossier ' + (r.message || ''));
verif(mails.at(-1).to === 'weber@ex.fr' && /confirmé/.test(mails.at(-1).sujet) && /quai Charles Frey/.test(mails.at(-1).texte) && /\?m=/.test(mails.at(-1).texte), 'mail de confirmation (lieu, lien pour changer)');
verif(dossier(dH.id).infos.rdv_cure_date === inst(3, '17:00') && dossier(dH.id).etapes.rdv_cure.fait, 'dossier : date et étape');
verif(agendas.rdv.evts.length === 1 && /Hugo WEBER/.test(agendas.rdv.evts[0].titre) && !pub.evts.some((e) => /WEBER/i.test(e.titre)), 'inscrit dans l\'agenda à part, jamais dans l\'agenda public');
verif(T.lignes_('Notifications').filter((x) => x.uid === 'cure' && x.titre === 'Nouveau rendez-vous').length === 1 && !T.lignes_('Notifications').some((x) => x.uid === 'autre' && /rendez-vous/i.test(x.titre)), 'notification au curé seulement');
const m1 = { m: r.data.jeton };

// ─── Lien commun : reconnaissance du dossier, pas de doublon ───
const dC = nouveau('Chloé', 'Dupont', 'dupont@ex.fr');
verif(post('rdv.public', commun).data.prerempli === null, 'lien commun : rien de prérempli');
verif(post('rdv.reserver', Object.assign({ debut: inst(3, '17:00'), infos: { contact_nom: 'A', email: 'a@ex.fr', telephone: '1', enfant_prenoms: 'Zoé', enfant_nom: 'Roth' } }, commun)).code === 'PRIS', 'créneau déjà pris : refusé');
verif(post('rdv.reserver', Object.assign({ debut: inst(3, '17:15'), infos: { contact_nom: 'A', email: 'pasbon', telephone: '1', enfant_prenoms: 'Zoé', enfant_nom: 'Roth' } }, commun)).code === 'INVALIDE', 'adresse invalide : refusée');
r = post('rdv.reserver', Object.assign({ debut: inst(3, '17:15'), infos: { contact_nom: 'Mme Dupont', email: 'dupont@ex.fr', telephone: '06', enfant_prenoms: 'Chloe', enfant_nom: 'DUPONT' } }, commun));
verif(r.ok && dossier(dC.id).infos.rdv_cure_date === inst(3, '17:15'), 'lien commun : dossier retrouvé par le nom de l\'enfant');
r = post('rdv.reserver', Object.assign({ debut: inst(1, '10:00'), infos: { contact_nom: 'X', email: 'intrus@ex.fr', telephone: '06', enfant_prenoms: 'Chloé', enfant_nom: 'Dupont' } }, commun));
verif(r.code === 'DEJA' && mails.at(-1).to === 'dupont@ex.fr' && !mails.some((x) => x.to === 'intrus@ex.fr'), 'déjà un rendez-vous : refusé, lien renvoyé à la bonne adresse seulement');

// ─── Réservé avant l'inscription : relié à la création du dossier ───
r = post('rdv.reserver', Object.assign({ debut: inst(1, '10:00'), infos: { contact_nom: 'M. Roth', email: 'roth@ex.fr', telephone: '06', enfant_prenoms: 'Zoé', enfant_nom: 'Roth' } }, commun));
const mZ = { m: r.data.jeton }, dZ = nouveau('Zoé', 'Roth', 'roth@ex.fr');
verif(dZ.rdv && dZ.rdv.debut === inst(1, '10:00') && dossier(dZ.id).etapes.rdv_cure, 'dossier créé ensuite : relié au rendez-vous');

// ─── Déplacer, annuler ───
r = post('rdv.reserver', Object.assign({ debut: inst(1, '10:15'), infos: {} }, m1));
verif(r.ok && r.data.jeton === m1.m && dossier(dH.id).infos.rdv_cure_date === inst(1, '10:15') && agendas.rdv.evts.filter((e) => /WEBER/.test(e.titre)).length === 1, 'déplacé : dossier et agenda suivent');
verif(post('rdv.public', commun).data.creneaux.some((c) => c.debut === inst(3, '17:00')), 'l\'ancien créneau est de nouveau libre');
// une fiche restée ouverte au secrétariat écrase les infos : le rendez-vous en ligne reste affiché
post('dossiers.modifier', { id: dH.id, infos: { enfant_prenoms: 'Hugo', enfant_nom: 'Weber', email: 'weber@ex.fr' } }, C);
verif(post('dossiers.lire', { id: dH.id }, C).data.rdv.debut === inst(1, '10:15'), 'fiche du dossier : le rendez-vous réservé fait foi');
verif(post('rdv.annuler', m1).ok && !agendas.rdv.evts.some((e) => /WEBER/.test(e.titre)) && !dossier(dH.id).infos.rdv_cure_date && !dossier(dH.id).etapes.rdv_cure, 'annulé par les parents : agenda et dossier libérés');
verif(post('rdv.annuler', m1).code === 'LIEN', 'deux annulations : la seconde est refusée');
r = post('rdv.reserver', Object.assign({ debut: inst(3, '17:00'), infos: inf }, m1));
verif(r.ok && r.data.rdv.enfant === 'Hugo' && r.data.jeton !== m1.m && dossier(dH.id).infos.rdv_cure_date === inst(3, '17:00'), 'après annulation, le même lien permet de reprendre un créneau');
const mH = { m: r.data.jeton }, idH = T.lignes_('Rdv').find((x) => x.jeton === mH.m).id;

// ─── Annulation par la paroisse ───
r = post('rendezvous.annuler', { id: idH, message: 'Obsèques ce jour-là.' }, C);
verif(r.ok && r.data.mail && /ne peut pas avoir lieu/.test(mails.at(-1).texte) && /Obsèques ce jour-là/.test(mails.at(-1).texte) && mails.at(-1).texte.includes('?m=' + mH.m), 'annulé par le curé : mail avec le lien pour rechoisir');
verif(post('rdv.public', mH).data.rdv === null && post('rendezvous.liste', {}, C).data.sans_rdv.some((d) => d.id === dH.id), 'la famille est de nouveau « sans rendez-vous »');

// ─── Jour même et rappel de la veille ───
const modif = (jeton, ch) => { const x = T.lignes_('Rdv').find((y) => y.jeton === jeton); T.ecrireLigne_('Rdv', Object.assign(x, ch)); };
const avant = mails.length;
verif(T.rappelerRendezVous() === 0 && mails.length === avant, 'réservé aujourd\'hui pour demain : pas de rappel en double');
modif(mZ.m, { maj_le: inst(-5, '10:00') });
verif(T.rappelerRendezVous() === 1 && mails.at(-1).to === 'roth@ex.fr' && mails.at(-1).sujet === 'Rappel : rendez-vous demain à 10 h', 'rappel la veille');
verif(T.rappelerRendezVous() === 0, 'un seul rappel');
modif(mZ.m, { debut: inst(0, '23:30'), fin: inst(0, '23:45') });
verif(post('rdv.annuler', mZ).code === 'FERME' && post('rdv.reserver', Object.assign({ debut: inst(1, '10:15') }, mZ)).code === 'FERME', 'le jour même : ni déplacement ni annulation');

// ─── Panne de l'agenda : la réservation tient, l'agenda est complété le matin ───
delete agendas.rdv; panne = true;
r = post('rdv.reserver', Object.assign({ debut: inst(3, '17:00'), infos: inf }, perso));
verif(r.ok, 'agenda en panne : réservation enregistrée quand même');
panne = false; T.rappelerRendezVous();
verif(agendas.rdv && agendas.rdv.evts.some((e) => /WEBER/.test(e.titre)), 'agenda complété ensuite');

// ─── Fermer une plage, formulaire, entretien ───
const pl = post('rendezvous.liste', {}, C).data.plages.find((x) => x.date === jour(3));
r = post('rendezvous.retirerPlage', { id: pl.id }, C).data;
verif(!r.plages.some((x) => x.id === pl.id) && r.rdvs.some((x) => /WEBER/.test(x.enfant)), 'plage fermée : les rendez-vous pris sont conservés');
r = post('public.demande', { type: 'premiere_communion', consentement: true, champs: { enfant_prenoms: 'Paul', enfant_nom: 'Meyer', enfant_naissance_date: '2018-01-01', telephone: '06', email: 'meyer@ex.fr', pere_nom: 'Meyer', preparation: 'Paroisse', bapteme_ou: 'À la paroisse La Croix glorieuse' } });
verif(r.ok && post('rdv.public', q(r.data.rdv)).data.prerempli.enfant_prenoms === 'Paul', 'après l\'inscription : lien personnel proposé ' + (r.message || ''));
modif(mZ.m, { debut: inst(-400, '10:00'), fin: inst(-400, '10:15') });
T.entretienRdv_();
verif(!T.lignes_('Rdv').some((x) => x.jeton === mZ.m) && T.lignes_('Rdv').length > 0, 'effacé un an après');
verif(T.quandRdv_('2027-06-01T15:15:00.000Z') === 'mardi 1er juin 2027 à 17 h 15', 'date en toutes lettres (heure d\'été)');
post('rendezvous.regler', { actif: false }, C);
verif(/calendar\.app\.google/.test(post('public.infos', { type: 'premiere_communion' }).data.rdv.url), 'hors service : retour à la page Google');

console.log(`${ok} vérifications réussies, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
