/**
 * Rendez-vous avec le curé (première communion) : réservation en ligne de la paroisse, à la place de la page Google.
 *  - Le curé ouvre des plages au coup par coup (page « Rendez-vous ») ; elles sont découpées en créneaux (15 min par défaut).
 *  - Un créneau n'est proposé que s'il est libre : ni réservé, ni pendant un événement de l'agenda public
 *    (sauf plage « proposer quand même »), ni pendant un événement de l'agenda « Rendez-vous du curé ». Au plus tôt le lendemain.
 *  - Réservation sur secretariat.croix-glorieuse.org/rendez-vous/, par un lien envoyé par mail :
 *      ?d=…&k=…  lien personnel d'un dossier (déjà rempli) ; ?c=…  lien commun (formulaire d'inscription, écoles) ;
 *      ?m=…      lien du mail de confirmation, pour déplacer ou annuler jusqu'à la veille.
 *  - Confirmé tout de suite : mail aux parents, notification au curé, dossier mis à jour ; rappel par mail la veille.
 *  - Les rendez-vous sont inscrits dans un agenda à part, « Rendez-vous du curé », jamais dans l'agenda public.
 *  RGPD : nom de l'enfant, nom, e-mail et téléphone du parent ; effacés un an après le rendez-vous.
 */

var RDV_ZONE = 'Europe/Paris';
var COLONNES_PLAGES = ['id', 'date', 'debut', 'fin', 'duree', 'malgre_agenda', 'cree_le', 'cree_par'];
var COLONNES_RDV = ['id', 'jeton', 'statut', 'debut', 'fin', 'lieu', 'dossier_id', 'enfant_prenoms', 'enfant_nom', 'contact_nom', 'email', 'telephone',
  'evenement_id', 'cree_le', 'maj_le', 'rappel_le', 'annule_par'];
var B_RDV = 'Prendre rendez-vous avec Monsieur le Curé';
var B_RDV_CHANGER = 'Déplacer ou annuler le rendez-vous';

function feuillesRdv_() { feuilleEsp_('RdvPlages', COLONNES_PLAGES); feuilleEsp_('Rdv', COLONNES_RDV); }
function rdvReglages_() {
  var r = json2_(props_().getProperty('RDV_REGLAGES'), {});
  return { actif: !!r.actif, lieu: r.lieu || 'Presbytère, 2 quai Charles Frey, Strasbourg', duree: Number(r.duree) || 15, cle: r.cle || '', agenda: r.agenda || '' };
}
function garderRdvReglages_(r) { props_().setProperty('RDV_REGLAGES', JSON.stringify(r)); return r; }
/** Réglages avec la clé du lien commun (créée au premier besoin). */
function rdvAvecCle_() {
  var r = rdvReglages_();
  return r.cle ? r : verrou_(function () { var x = rdvReglages_(); if (!x.cle) { x.cle = jeton_(); garderRdvReglages_(x); } return x; });
}
function urlRdv_(params) {
  var base = String(json2_(props_().getProperty('REGLAGES'), {}).url_formulaires || 'https://secretariat.croix-glorieuse.org/').replace(/\/?$/, '/');
  return base + 'rendez-vous/?' + Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
}
/** Lien commun si la réservation de la paroisse est en service, sinon '' (la page Google reste utilisée). Appelé par reglages_(). */
function lienRdvCommun_() { var r = rdvReglages_(); return r.actif && r.cle ? urlRdv_({ c: r.cle }) : ''; }
function signerDossierRdv_(id) { return hex_(Utilities.computeHmacSha256Signature('rdv|' + id, secretChef_())).slice(0, 32); }
function lienRdvDossier_(id) { return urlRdv_({ d: id, k: signerDossierRdv_(id) }); }

// ─── Dates (heure de Strasbourg) ───

function jourRdv_(d) { return Utilities.formatDate(new Date(d), RDV_ZONE, 'yyyy-MM-dd'); }
function heureRdv_(d) { return Utilities.formatDate(new Date(d), RDV_ZONE, 'HH:mm'); }
function demainRdv_() { return jourRdv_(new Date(new Date(aujourdhui_() + 'T12:00:00').getTime() + 86400000)); }
function minutesRdv_(h) { var x = String(h).split(':'); return Number(x[0]) * 60 + Number(x[1]); }
function instantRdv_(date, minutes) { return new Date(date + 'T' + ('0' + Math.floor(minutes / 60)).slice(-2) + ':' + ('0' + minutes % 60).slice(-2) + ':00'); }
/** « mardi 12 janvier 2027 à 17 h 15 » */
function quandRdv_(iso) {
  var j = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var m = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var d = jourRdv_(iso).split('-').map(Number), h = heureRdv_(iso).split(':');
  return j[new Date(d[0], d[1] - 1, d[2], 12).getDay()] + ' ' + (d[2] === 1 ? '1er' : d[2]) + ' ' + m[d[1] - 1] + ' ' + d[0] + ' à ' + Number(h[0]) + ' h' + (h[1] === '00' ? '' : ' ' + h[1]);
}

// ─── Agenda à part ───

/** Agenda « Rendez-vous du curé » du compte de la paroisse (non public). creer : le créer s'il n'existe pas. */
function agendaRdv_(creer) {
  var r = rdvReglages_(), cal = r.agenda ? CalendarApp.getCalendarById(r.agenda) : null;
  if (cal || !creer) return cal;
  cal = CalendarApp.createCalendar('Rendez-vous du curé', { timeZone: RDV_ZONE, summary: 'Rendez-vous réservés en ligne (appli du secrétariat). Ne pas rendre public.' });
  r.agenda = cal.getId(); garderRdvReglages_(r);
  return cal;
}
/** Inscrit ou déplace le rendez-vous dans l'agenda ; l'échec n'empêche jamais la réservation (repris par la tâche du matin). */
function agendaEcrireRdv_(x) {
  try {
    var cal = agendaRdv_(true), ev = x.evenement_id ? cal.getEventById(x.evenement_id) : null;
    if (x.statut === 'annule') { if (ev) ev.deleteEvent(); return ''; }
    var debut = new Date(x.debut), fin = new Date(x.fin);
    if (ev) { ev.setTime(debut, fin); ev.setLocation(x.lieu || ''); return x.evenement_id; }
    ev = cal.createEvent('Première communion – ' + enfantRdv_(x), debut, fin, { location: x.lieu || '',
      description: x.contact_nom + (x.telephone ? '\n' + x.telephone : '') + '\n' + x.email + '\n\nPour déplacer ou annuler : appli du secrétariat → Rendez-vous (les parents sont alors prévenus).' });
    ev.setTag('rdv', x.id);
    return ev.getId();
  } catch (e) { console.error('agenda rendez-vous', e); return x.evenement_id || ''; }
}
function enfantRdv_(x) { return [x.enfant_prenoms, String(x.enfant_nom || '').toUpperCase()].filter(String).join(' '); }

// ─── Créneaux ───

function rdvActifs_() { return lignes_('Rdv').filter(function (x) { return x.statut === 'pris'; }); }
/** Événements qui occupent le curé entre deux dates : agenda public (sauf « Pas de… » et journées entières) et ajouts à la main dans l'agenda à part. */
function occupationsRdv_(debut, fin) {
  var l = [];
  calendrier_().getEvents(debut, fin).forEach(function (ev) {
    if (ev.isAllDayEvent() || /^\s*pas d[e']/i.test(ev.getTitle())) return;
    l.push({ debut: ev.getStartTime().getTime(), fin: ev.getEndTime().getTime(), titre: ev.getTitle(), public: true });
  });
  var cal = agendaRdv_(false);
  if (cal) cal.getEvents(debut, fin).forEach(function (ev) {
    if (!ev.getTag('rdv')) l.push({ debut: ev.getStartTime().getTime(), fin: ev.getEndTime().getTime(), titre: ev.getTitle(), public: false });
  });
  return l;
}
/** Plages à venir avec l'état de chaque créneau : libre, pris (rendez-vous), occupe (événement), trop_tard (aujourd'hui). sauf : rendez-vous ignoré (déplacement). */
function plagesRdv_(sauf) {
  var auj = aujourdhui_(), plages = lignes_('RdvPlages').filter(function (p) { return p.date >= auj; })
    .sort(function (a, b) { return (a.date + a.debut).localeCompare(b.date + b.debut); });
  if (!plages.length) return [];
  var occ = occupationsRdv_(instantRdv_(plages[0].date, 0), new Date(instantRdv_(plages[plages.length - 1].date, 0).getTime() + 86400000));
  var pris = rdvActifs_().filter(function (x) { return x.id !== sauf; });
  return plages.map(function (p) {
    var duree = Number(p.duree) || 15, creneaux = [];
    for (var m = minutesRdv_(p.debut); m + duree <= minutesRdv_(p.fin); m += duree) {
      var t0 = instantRdv_(p.date, m).getTime(), t1 = t0 + duree * 60000;
      var chevauche = function (a, b) { return a < t1 && b > t0; };
      var r = pris.filter(function (x) { return chevauche(new Date(x.debut).getTime(), new Date(x.fin).getTime()); })[0];
      var o = r ? null : occ.filter(function (x) { return chevauche(x.debut, x.fin) && !(x.public && p.malgre_agenda === 'oui'); })[0];
      creneaux.push({ debut: new Date(t0).toISOString(), fin: new Date(t1).toISOString(),
        etat: r ? 'pris' : p.date <= auj ? 'trop_tard' : o ? 'occupe' : 'libre', rdv: r ? r.id : '', motif: o ? o.titre : '' });
    }
    return { id: p.id, date: p.date, debut: p.debut, fin: p.fin, duree: duree, malgre_agenda: p.malgre_agenda === 'oui', creneaux: creneaux };
  });
}
function creneauxLibres_(sauf) {
  var l = [];
  plagesRdv_(sauf).forEach(function (p) { p.creneaux.forEach(function (c) { if (c.etat === 'libre') l.push({ debut: c.debut, fin: c.fin }); }); });
  return l;
}

// ─── Dossiers ───

function memeEnfantRdv_(prenomsA, nomA, prenomsB, nomB) { return memeNom_(nomA, nomB) && prenomCommun_(prenomsA, prenomsB); }
function dossiersRdv_() { return lignes_('Dossiers').filter(function (d) { return d.type === 'premiere_communion' && d.etat === 'ouvert'; }); }
function dossierDeLEnfant_(prenoms, nom) {
  return dossiersRdv_().filter(function (d) { var i = json2_(d.donnees, {}).infos || {}; return memeEnfantRdv_(i.enfant_prenoms || '', i.enfant_nom || '', prenoms, nom); })[0] || null;
}
/** Rendez-vous noté à la main ou pris par la page Google (et non par cette réservation). */
function rdvSaisi_(i) { return !!i.rdv_cure_date && String(i.rdv_cure_evenement || '').indexOf('rdv:') !== 0; }
/** Rendez-vous en cours d'un dossier (pour la fiche du dossier). */
function rdvDuDossier_(d) {
  if (d.type !== 'premiere_communion' || !db_().getSheetByName('Rdv')) return null;
  var x = dernierRdv_(d.id);
  return x ? { id: x.id, debut: x.debut, fin: x.fin, lieu: x.lieu, contact_nom: x.contact_nom, telephone: x.telephone, cree_le: x.cree_le } : null;
}
function dernierRdv_(dossierId) { return rdvActifs_().filter(function (y) { return y.dossier_id === dossierId; }).sort(function (a, b) { return b.debut.localeCompare(a.debut); })[0] || null; }
/** Reporte le rendez-vous dans le dossier : date, étape, historique. À appeler sous verrou. */
function reporterRdv_(x, texte, par) {
  if (!x.dossier_id) return;
  var d = lignes_('Dossiers').filter(function (y) { return y.id === x.dossier_id; })[0];
  if (!d) return;
  var don = json2_(d.donnees, {}), pris = x.statut === 'pris';
  don.infos = don.infos || {}; don.etapes = don.etapes || {};
  don.infos.rdv_cure_date = pris ? x.debut : ''; don.infos.rdv_cure_lieu = pris ? x.lieu : ''; don.infos.rdv_cure_evenement = pris ? 'rdv:' + x.id : '';
  if (pris) { if (!(don.etapes.rdv_cure || {}).fait) don.etapes.rdv_cure = { fait: true, date: maintenant_(), par: 'Réservation en ligne', libelle: 'Rendez-vous avec le curé' }; }
  else delete don.etapes.rdv_cure;
  d.donnees = JSON.stringify(don);
  ajouterHistorique_(d, par, texte);
  d.maj_le = maintenant_(); d.maj_par = par;
  ecrireLigne_('Dossiers', d);
}
/** Nouveau dossier (formulaire rempli après la réservation) : relié au rendez-vous déjà pris. */
function relierRdvNouveauDossier_(d) {
  if (!d || d.type !== 'premiere_communion' || !db_().getSheetByName('Rdv')) return;
  try {
    verrou_(function () {
      var i = json2_(d.donnees, {}).infos || {};
      var x = rdvActifs_().filter(function (y) { return !y.dossier_id && memeEnfantRdv_(y.enfant_prenoms, y.enfant_nom, i.enfant_prenoms || '', i.enfant_nom || ''); })[0];
      if (!x) return;
      x.dossier_id = d.id; ecrireLigne_('Rdv', x);
      reporterRdv_(x, 'Rendez-vous avec le curé déjà réservé : ' + quandRdv_(x.debut), 'Réservation en ligne');
    });
  } catch (e) { console.error('relierRdvNouveauDossier_', e); }
}

// ─── Mails et notifications ───

function mailRdv_(x, sujet, texte, boutons) {
  try {
    var opts = optionsEnvoi_();
    GmailApp.sendEmail(x.email, sujet, corpsTexte_(texte, 'paroisse', boutons), { name: opts.name, from: opts.from, htmlBody: corpsHtml_(texte, 'paroisse', boutons) });
    return true;
  } catch (e) { console.error('mail rendez-vous', e); return false; }
}
function detailRdv_(x) { return quandRdv_(x.debut).replace(/^./, function (c) { return c.toUpperCase(); }) + '\n' + x.lieu; }
function boutonChangerRdv_(x) { return [{ texte: B_RDV_CHANGER, url: urlRdv_({ m: x.jeton }) }]; }
function mailConfirmationRdv_(x, deplace) {
  return mailRdv_(x, (deplace ? 'Rendez-vous déplacé – ' : 'Rendez-vous confirmé – ') + quandRdv_(x.debut),
    'Bonjour,\n\nVotre rendez-vous avec Monsieur le Curé, pour la première communion de ' + x.enfant_prenoms + ', est ' + (deplace ? 'déplacé' : 'confirmé') + ' :\n\n' + detailRdv_(x) +
    '\n\nEn cas d\'empêchement, vous pouvez déplacer ou annuler ce rendez-vous jusqu\'à la veille :\n[Bouton : ' + B_RDV_CHANGER + ']\n\n' + FORMULE_FIN, boutonChangerRdv_(x));
}
/** Le curé (rôle ou signature), sinon les administrateurs. */
function destinatairesCure_() {
  var us = lignes_('Utilisateurs').filter(estActif_), cures = us.filter(function (u) { return u.role === 'cure' || u.signature === 'cure'; });
  return cures.length ? cures : us.filter(function (u) { return u.role === 'admin'; });
}
function prevenirCureRdv_(titre, x, texte) {
  destinatairesCure_().forEach(function (u) { notifier_(u.id, titre, enfantRdv_(x) + ' – ' + texte, '#/rendez-vous'); });
}

// ─── Page publique ───

function rdvParJeton_(m) {
  var x = /^[a-f0-9]{32}$/.test(String(m || '')) ? lignes_('Rdv').filter(function (y) { return y.jeton === m; })[0] : null;
  if (!x) throw erreur_('LIEN', 'Ce lien n\'est pas valable.');
  return x;
}
/** Vérifie le lien ; renvoie { rdv, dossier }. */
function accesRdv_(p) {
  feuillesRdv_();
  if (p.m) { var x = rdvParJeton_(p.m); return { rdv: x.statut === 'pris' ? x : null, annule: x.statut === 'annule' ? x : null, dossier: null }; }
  var r = rdvReglages_();
  if (p.d) {
    if (String(p.k || '') !== signerDossierRdv_(String(p.d))) throw erreur_('LIEN', 'Ce lien n\'est pas valable.');
    var d = lignes_('Dossiers').filter(function (y) { return y.id === p.d; })[0];
    if (!d || d.type !== 'premiere_communion' || d.etat !== 'ouvert') throw erreur_('LIEN', 'Ce lien n\'est plus valable. Contactez le secrétariat de la paroisse.');
    return { rdv: dernierRdv_(d.id), dossier: d };
  }
  if (!r.cle || String(p.c || '') !== r.cle) throw erreur_('LIEN', 'Ce lien n\'est pas valable.');
  return { rdv: null, dossier: null };
}
function modifiableRdv_(x) { return jourRdv_(x.debut) > aujourdhui_(); }
function rdvPublic_(x) { return x ? { debut: x.debut, fin: x.fin, lieu: x.lieu, enfant: x.enfant_prenoms, modifiable: modifiableRdv_(x), passe: new Date(x.fin).getTime() < Date.now() } : null; }
function prerempliRdv_(d) {
  var i = json2_(d.donnees, {}).infos || {};
  return { enfant_prenoms: i.enfant_prenoms || '', enfant_nom: i.enfant_nom || '', email: d.email || '', telephone: d.telephone || '',
    contact_nom: [i.pere_prenom, i.pere_nom].filter(Boolean).join(' ') || [i.mere_prenom, i.mere_nom_jeune_fille].filter(Boolean).join(' ') };
}
function etatPublicRdv_(a) {
  var r = rdvReglages_(), vieux = a.annule || null, d = a.dossier;
  return { lieu: r.lieu, rdv: rdvPublic_(a.rdv), creneaux: a.rdv && !modifiableRdv_(a.rdv) ? [] : creneauxLibres_(a.rdv ? a.rdv.id : ''),
    prerempli: d ? prerempliRdv_(d) : vieux ? { enfant_prenoms: vieux.enfant_prenoms, enfant_nom: vieux.enfant_nom, email: vieux.email, telephone: vieux.telephone, contact_nom: vieux.contact_nom } : null };
}
function actionRdvPublique_(action, p) {
  compteurChef_('rdv_' + String(p.m || p.d || 'c').slice(0, 32), p.m || p.d ? 60 : 300, 3600, 'Trop de demandes en peu de temps. Réessayez dans une heure.');
  if (action === 'rdv.public') return etatPublicRdv_(accesRdv_(p));
  if (action === 'rdv.reserver') return reserverRdv_(p);
  if (action === 'rdv.annuler') {
    var y = verrou_(function () {
      var x = accesRdv_(p).rdv;
      if (!x) throw erreur_('LIEN', 'Ce rendez-vous est déjà annulé.');
      if (!modifiableRdv_(x)) throw erreur_('FERME', 'Un rendez-vous s\'annule au plus tard la veille. Merci d\'appeler le secrétariat de la paroisse.');
      return annulerRdvLigne_(x, 'les parents');
    });
    prevenirCureRdv_('Rendez-vous annulé', y, quandRdv_(y.debut));
    return etatPublicRdv_(accesRdv_(p));
  }
  throw erreur_('ACTION', 'Action inconnue.');
}
/** Sous verrou : marque annulé, libère le créneau, met à jour l'agenda et le dossier. */
function annulerRdvLigne_(x, par) {
  x.statut = 'annule'; x.annule_par = par; x.maj_le = maintenant_();
  agendaEcrireRdv_(x); x.evenement_id = '';
  ecrireLigne_('Rdv', x);
  reporterRdv_(x, 'Rendez-vous avec le curé du ' + quandRdv_(x.debut) + ' annulé par ' + par, par === 'les parents' ? 'Réservation en ligne' : par);
  return x;
}
function reserverRdv_(p) {
  if (p.site_web) return { rdv: null, creneaux: [] };   // pot de miel anti-robots
  var court = function (v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 120); };
  var f = p.infos || {}, avant = '', deja = null;
  var x = verrou_(function () {
    var a = accesRdv_(p), x = a.rdv;
    if (x && !modifiableRdv_(x)) throw erreur_('FERME', 'Un rendez-vous se déplace au plus tard la veille. Merci d\'appeler le secrétariat de la paroisse.');
    if (!x) {
      var i = a.dossier ? json2_(a.dossier.donnees, {}).infos || {} : a.annule || {};
      x = { id: uid_(), jeton: jeton_(), statut: 'pris', cree_le: maintenant_(), evenement_id: '',
        enfant_prenoms: court(i.enfant_prenoms || f.enfant_prenoms, 80), enfant_nom: court(i.enfant_nom || f.enfant_nom, 80),
        contact_nom: court(f.contact_nom), email: normMail_(f.email), telephone: court(f.telephone, 40), dossier_id: a.dossier ? a.dossier.id : (a.annule || {}).dossier_id || '' };
      if (!x.enfant_prenoms || !x.enfant_nom) throw erreur_('INVALIDE', 'Indiquez le prénom et le nom de l\'enfant.');
      if (!x.contact_nom) throw erreur_('INVALIDE', 'Indiquez votre nom.');
      if (!x.email) throw erreur_('INVALIDE', 'Adresse e-mail invalide.');
      if (!x.telephone) throw erreur_('INVALIDE', 'Indiquez un numéro de téléphone.');
      deja = rdvActifs_().filter(function (y) {
        return new Date(y.fin).getTime() > Date.now() && ((x.dossier_id && y.dossier_id === x.dossier_id) || memeEnfantRdv_(y.enfant_prenoms, y.enfant_nom, x.enfant_prenoms, x.enfant_nom));
      })[0] || null;
      if (deja) return null;
      if (!x.dossier_id) { var d = dossierDeLEnfant_(x.enfant_prenoms, x.enfant_nom); if (d) x.dossier_id = d.id; }
    } else avant = x.debut;
    var voulu = new Date(p.debut).getTime();
    var c = creneauxLibres_(x.id).filter(function (y) { return new Date(y.debut).getTime() === voulu; })[0];
    if (!c) throw erreur_('PRIS', 'Ce créneau vient d\'être pris. Merci d\'en choisir un autre.');
    x.debut = c.debut; x.fin = c.fin; x.lieu = rdvReglages_().lieu; x.maj_le = maintenant_(); x.rappel_le = '';
    x.evenement_id = agendaEcrireRdv_(x);
    ecrireLigne_('Rdv', x);
    reporterRdv_(x, 'Rendez-vous avec le curé ' + (avant ? 'déplacé au ' : 'réservé en ligne : ') + quandRdv_(x.debut), 'Réservation en ligne');
    return x;
  });
  if (deja) {   // le mail part à l'adresse de la réservation, jamais à celle qui vient d'être saisie
    mailConfirmationRdv_(deja, false);
    throw erreur_('DEJA', 'Un rendez-vous est déjà réservé pour cet enfant. Nous venons de renvoyer le mail de confirmation : il permet de le déplacer ou de l\'annuler.');
  }
  var envoye = mailConfirmationRdv_(x, !!avant);
  prevenirCureRdv_(avant ? 'Rendez-vous déplacé' : 'Nouveau rendez-vous', x, quandRdv_(x.debut) + (avant ? ' (au lieu du ' + quandRdv_(avant) + ')' : ''));
  return { rdv: rdvPublic_(x), jeton: x.jeton, mail: envoye, creneaux: [] };
}

// ─── Page « Rendez-vous » de l'appli (accès : dossiers de première communion) ───

function exigerRdv_(s, modifier) {
  if (s.role === 'admin' || (modifier ? peutModifier_ : peutLire_)(s, 'dossiers', 'premiere_communion')) return;
  throw interdit_('Vous n\'avez pas accès aux rendez-vous de première communion.');
}
function listerRdvRoute_(p, s) {
  exigerRdv_(s, false);
  feuillesRdv_();
  var r = rdvReglages_(), recents = new Date(Date.now() - 60 * 86400000).toISOString(), actifs = rdvActifs_(), avecRdv = {};
  actifs.forEach(function (x) { if (x.dossier_id) avecRdv[x.dossier_id] = true; });
  return {
    reglages: { actif: r.actif, lieu: r.lieu, duree: r.duree, agenda: !!r.agenda }, lien: r.cle ? urlRdv_({ c: r.cle }) : '', plages: plagesRdv_(),
    rdvs: actifs.filter(function (x) { return x.debut >= recents; }).sort(function (a, b) { return a.debut.localeCompare(b.debut); }).map(function (x) {
      return { id: x.id, debut: x.debut, fin: x.fin, lieu: x.lieu, enfant: enfantRdv_(x), contact_nom: x.contact_nom, email: x.email, telephone: x.telephone, dossier_id: x.dossier_id, rappel_le: x.rappel_le };
    }),
    sans_rdv: dossiersRdv_().filter(function (d) { return !avecRdv[d.id] && !rdvSaisi_(json2_(d.donnees, {}).infos || {}); }).map(function (d) {
      var i = json2_(d.donnees, {});
      return { id: d.id, nom: d.nom, email: normMail_(d.email), invite_le: i.rdv_invite_le || '' };
    }).sort(function (a, b) { return String(a.nom).localeCompare(String(b.nom), 'fr'); })
  };
}
function ajouterPlageRdvRoute_(p, s) {
  exigerRdv_(s, true);
  var h = /^([01]\d|2[0-3]):[0-5]\d$/, date = String(p.date || ''), debut = String(p.debut || ''), fin = String(p.fin || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !h.test(debut) || !h.test(fin)) throw erreur_('INVALIDE', 'Indiquez la date, l\'heure de début et l\'heure de fin.');
  if (date <= aujourdhui_()) throw erreur_('INVALIDE', 'Choisissez une date à partir de demain : les parents réservent au plus tard la veille.');
  rdvAvecCle_();
  verrou_(function () {
    feuillesRdv_();
    var duree = rdvReglages_().duree;
    if (minutesRdv_(fin) - minutesRdv_(debut) < duree) throw erreur_('INVALIDE', 'La plage doit durer au moins ' + duree + ' minutes.');
    var autre = lignes_('RdvPlages').filter(function (x) { return x.date === date && x.debut < fin && x.fin > debut; })[0];
    if (autre) throw erreur_('INVALIDE', 'Cette plage en chevauche une autre (' + autre.debut + ' – ' + autre.fin + ').');
    ecrireLigne_('RdvPlages', { id: uid_(), date: date, debut: debut, fin: fin, duree: duree, malgre_agenda: p.malgre_agenda ? 'oui' : 'non', cree_le: maintenant_(), cree_par: s.nom });
  });
  assurerRappelsRdv_();
  journaliser_(s, 'Rendez-vous : plage ouverte', dateFr_(date) + ' ' + debut + ' – ' + fin);
  return listerRdvRoute_(p, s);
}
/** Ferme une plage : les créneaux libres ne sont plus proposés ; les rendez-vous déjà pris sont conservés. */
function retirerPlageRdvRoute_(p, s) {
  exigerRdv_(s, true);
  verrou_(function () {
    var x = lignes_('RdvPlages').filter(function (y) { return y.id === p.id; })[0];
    if (x) { feuille_('RdvPlages').deleteRow(x._ligne); oublierLignes_(); }
  });
  journaliser_(s, 'Rendez-vous : plage fermée', '');
  return listerRdvRoute_(p, s);
}
/** Annulation par la paroisse : les parents reçoivent un mail avec le lien pour choisir un autre créneau. */
function annulerRdvRoute_(p, s) {
  exigerRdv_(s, true);
  var x = verrou_(function () {
    var y = rdvActifs_().filter(function (z) { return z.id === p.id; })[0];
    if (!y) throw erreur_('INTROUVABLE', 'Ce rendez-vous est déjà annulé.');
    return annulerRdvLigne_(y, s.nom);
  });
  var mot = String(p.message || '').trim().slice(0, 1000);
  var ok = mailRdv_(x, 'Rendez-vous annulé – ' + quandRdv_(x.debut), 'Bonjour,\n\nVotre rendez-vous avec Monsieur le Curé, pour la première communion de ' + x.enfant_prenoms + ', prévu ' + quandRdv_(x.debut) +
    ', ne peut pas avoir lieu. Nous vous prions de nous en excuser.' + (mot ? '\n\n' + mot : '') + '\n\nMerci de choisir un autre créneau :\n[Bouton : ' + B_RDV + ']\n\n' + FORMULE_FIN,
    [{ texte: B_RDV, url: urlRdv_({ m: x.jeton }) }]);
  journaliser_(s, 'Rendez-vous annulé', enfantRdv_(x) + ' – ' + quandRdv_(x.debut));
  var r = listerRdvRoute_(p, s); r.mail = ok;
  return r;
}
/** Envoie à chaque famille choisie son lien personnel de réservation. */
function inviterRdvRoute_(p, s) {
  exigerRdv_(s, true);
  feuillesRdv_();
  var ids = p.ids || [], liste = dossiersRdv_().filter(function (d) { return ids.indexOf(d.id) > -1 && normMail_(d.email); });
  if (!liste.length) throw erreur_('INVALIDE', 'Aucune adresse e-mail parmi les dossiers choisis.');
  var quota = MailApp.getRemainingDailyQuota();
  if (liste.length > quota) throw erreur_('QUOTA', 'Quota Gmail insuffisant aujourd\'hui : ' + quota + ' envois restants.');
  var opts = optionsEnvoi_(), faits = [];
  try {
    liste.forEach(function (d) {
      var ctx = { prenom: (json2_(d.donnees, {}).infos || {}).enfant_prenoms || d.nom }, boutons = [{ texte: B_RDV, url: lienRdvDossier_(d.id) }];
      var corps = remplirModeleServeur_(p.corps, ctx), sujet = remplirModeleServeur_(p.sujet, ctx);
      GmailApp.sendEmail(d.email, sujet, corpsTexte_(corps, p.signature, boutons), { name: opts.name, from: opts.from, htmlBody: corpsHtml_(corps, p.signature, boutons) });
      faits.push(d.id);
    });
  } finally {   // même si un envoi échoue : on sait à qui le lien est déjà parti
    if (faits.length) verrou_(function () {
      lignes_('Dossiers').filter(function (d) { return faits.indexOf(d.id) > -1; }).forEach(function (d) {
        var don = json2_(d.donnees, {}); don.rdv_invite_le = maintenant_(); d.donnees = JSON.stringify(don);
        ajouterHistorique_(d, s.nom, 'Lien de réservation du rendez-vous avec le curé envoyé');
        ecrireLigne_('Dossiers', d);
      });
    });
  }
  journaliser_(s, 'Rendez-vous : liens envoyés', String(faits.length));
  return { nb: faits.length };
}
function ecrireRdvReglagesRoute_(p, s) {
  exigerRdv_(s, true);
  rdvAvecCle_();
  verrou_(function () {
    var r = rdvReglages_();
    if (p.actif !== undefined) r.actif = !!p.actif;
    if (p.lieu !== undefined) r.lieu = String(p.lieu).trim().slice(0, 200);
    if (p.duree !== undefined) { var n = Math.round(Number(p.duree)); if (!(n >= 5 && n <= 120)) throw erreur_('INVALIDE', 'Durée : de 5 à 120 minutes.'); r.duree = n; }
    garderRdvReglages_(r);
  });
  if (p.actif) { assurerRappelsRdv_(); try { agendaRdv_(true); } catch (e) { console.error('agenda rendez-vous', e); } }
  journaliser_(s, 'Rendez-vous : réglages modifiés', p.actif === undefined ? '' : p.actif ? 'réservation de la paroisse en service' : 'page Google en service');
  return listerRdvRoute_(p, s);
}

// ─── Rappels (chaque matin) et entretien ───

function assurerRappelsRdv_() {
  try {
    if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'rappelerRendezVous'; }))
      ScriptApp.newTrigger('rappelerRendezVous').timeBased().everyDays(1).atHour(9).inTimezone(RDV_ZONE).create();
  } catch (e) { console.error('assurerRappelsRdv_', e); }
}
/** Chaque matin vers 9 h : rappel aux parents dont le rendez-vous est demain ; inscrit à l'agenda ce qui n'a pas pu l'être. */
function rappelerRendezVous() {
  if (!db_().getSheetByName('Rdv')) return 0;
  var demain = demainRdv_(), auj = aujourdhui_(), n = 0;
  rdvActifs_().filter(function (x) { return jourRdv_(x.debut) >= auj; }).forEach(function (x) {
    var agenda = x.evenement_id || agendaEcrireRdv_(x), rappel = '';
    // réservé ou déplacé aujourd'hui pour demain : la confirmation vient de partir, pas de second mail
    if (jourRdv_(x.debut) === demain && !x.rappel_le && jourRdv_(x.maj_le) !== auj &&
      mailRdv_(x, 'Rappel : rendez-vous demain à ' + quandRdv_(x.debut).split(' à ')[1], 'Bonjour,\n\nNous vous rappelons votre rendez-vous avec Monsieur le Curé, pour la première communion de ' + x.enfant_prenoms + ' :\n\n' + detailRdv_(x) +
        '\n\nEn cas d\'empêchement, merci de le déplacer ou de l\'annuler dès aujourd\'hui :\n[Bouton : ' + B_RDV_CHANGER + ']\n\n' + FORMULE_FIN, boutonChangerRdv_(x))) { rappel = maintenant_(); n++; }
    if (!rappel && agenda === x.evenement_id) return;
    verrou_(function () {
      var y = lignes_('Rdv').filter(function (z) { return z.id === x.id; })[0];
      if (!y) return;
      if (rappel) y.rappel_le = rappel;
      if (!y.evenement_id) y.evenement_id = agenda;
      ecrireLigne_('Rdv', y);
    });
  });
  return n;
}
/** RGPD : rendez-vous (feuille et agenda) et plages effacés un an après leur date. */
function entretienRdv_() {
  if (!db_().getSheetByName('Rdv')) return;
  var limite = new Date(Date.now() - 365 * 86400000).toISOString(), cal = agendaRdv_(false);
  if (cal) lignes_('Rdv').filter(function (x) { return x.debut < limite && x.evenement_id; }).forEach(function (x) {
    try { var ev = cal.getEventById(x.evenement_id); if (ev) ev.deleteEvent(); } catch (e) {}
  });
  purgerFeuille_('Rdv', 'debut', 365, false);
  purgerFeuille_('RdvPlages', 'date', 365, false);
}
