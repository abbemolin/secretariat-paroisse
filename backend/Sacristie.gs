/**
 * Écran de la sacristie : tablette posée sur le chasublier, page #/sacristie de l'appli, sans connexion.
 * Protégée par la propriété du script CLE_SACRISTIE (comme l'écran Macro Deck avec CLE_ECRAN) :
 * lancer une fois creerCleSacristie() dans l'éditeur, puis ouvrir sur la tablette l'adresse affichée dans le journal.
 * Ce que la page reçoit : messes de l'agenda public, intentions validées (type et texte seulement, jamais le nom
 * ni l'adresse du donateur), messes libres, règles de l'ordo. Ce qu'elle peut faire : « J'ai célébré » (et l'annuler),
 * une nouvelle intention sur une messe libre, une messe privée déjà célébrée.
 */

var SAC_JOURS = 15;          // jours envoyés à la tablette (gardés en mémoire en cas de coupure)
var SAC_JOURS_LIBRES = 30;   // messes libres proposées pour une nouvelle intention
var SAC_PRETRES = [{ cle: 'molin', nom: 'Abbé Molin' }, { cle: 'legall', nom: 'Abbé Le Gall' }, { cle: 'autre', nom: 'Autre prêtre' }];
var SAC_SESSION = { uid: 'sacristie', nom: 'Écran de la sacristie' };

function actionSacristie_(action, req) {
  sacristieCle_(req.cle);
  var p = req.payload || {};
  if (action === 'sacristie.etat') { sacRapportEcrire_(p.rapport); return sacristieEtat_(); }
  if (action === 'sacristie.mois') return sacristieMois_(p);
  if (action === 'sacristie.celebrer') return sacristieCelebrer_(p);
  if (action === 'sacristie.ajouter') return sacristieAjouter_(p);
  if (action === 'sacristie.privee') return sacristiePrivee_(p);
  throw erreur_('ACTION_INCONNUE', 'Action inconnue : ' + action);
}

function sacristieCle_(cle) {
  var attendue = props_().getProperty('CLE_SACRISTIE');
  if (!attendue || !cle || String(cle) !== attendue) { Utilities.sleep(1000); throw erreur_('INTERDIT', 'Clé invalide.'); }
}

/** À lancer une fois dans l'éditeur Apps Script : crée la clé et affiche l'adresse à ouvrir sur la tablette. */
function creerCleSacristie() {
  var cle = Utilities.getUuid().replace(/-/g, '');
  props_().setProperty('CLE_SACRISTIE', cle);
  console.log('Adresse à ouvrir sur la tablette : https://secretariat.croix-glorieuse.org/#/sacristie?cle=' + cle);
  return cle;
}

function sacType_(t) { return INT_TYPES_APP.indexOf(t) > -1 ? t : 'Défunt'; }
function sacTexte_(t) {
  var s = String(t || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!s) throw erreur_('INVALIDE', 'Veuillez écrire l’intention.');
  return s;
}
function sacPretre_(cle) {
  var x = SAC_PRETRES.filter(function (p) { return p.cle === cle; })[0];
  if (!x) throw erreur_('INVALIDE', 'Prêtre inconnu.');
  return x.cle;
}
function sacHeureMaintenant_() { return Utilities.formatDate(new Date(), 'Europe/Paris', 'HH:mm'); }

/** Messes de l'agenda public entre deux jours (heure locale). */
function sacMesses_(debut, fin) {
  return evenementsAgendaApi_(ajouterJours_(debut, -1) + 'T12:00:00Z', ajouterJours_(fin, 1) + 'T12:00:00Z')
    .filter(function (e) { return e.start.dateTime && estMesseAgenda_(e); })
    .map(function (e) { return { date: e.start.dateTime.slice(0, 10), heure: e.start.dateTime.slice(11, 16), titre: String(e.summary || '').slice(0, 80) }; })
    .filter(function (m) { return m.date >= debut && m.date <= fin; });
}

/** Une intention telle que la tablette la voit (sans donateur). */
function sacIntention_(x) {
  return {
    id: x.id, date: x.date_messe, heure: String(x.heure_messe || '').slice(0, 5), type: x.type_intention || 'Défunt',
    texte: String(x.nom_intention || '').slice(0, 200), celebrant: x.celebrant || '', celebre_le: x.celebre_le || '',
    privee: /^prive/.test(String(x.google_event_id || ''))
  };
}

function sacristieEtat_() {
  var auj = aujourdhui_(), hier = ajouterJours_(auj, -1), fin = ajouterJours_(auj, Math.max(SAC_JOURS, SAC_JOURS_LIBRES)), finAff = ajouterJours_(auj, SAC_JOURS);
  var messes = sacMesses_(hier, fin);   // depuis hier : rappel des messes non déclarées
  var lignes = sb_('get', '/rest/v1/intentions?select=id,date_messe,heure_messe,type_intention,nom_intention,statut,en_edition,celebrant,celebre_le,google_event_id'
    + '&date_messe=gte.' + hier + '&date_messe=lte.' + fin + '&statut=in.(valide,en_attente)&order=date_messe.asc,heure_messe.asc') || [];
  var pris = {};
  lignes.forEach(function (i) { pris[i.date_messe + ' ' + String(i.heure_messe || '').slice(0, 5)] = 1; });
  var maint = sacHeureMaintenant_();
  var libres = messes.filter(function (m) { return !pris[m.date + ' ' + m.heure] && (m.date > auj || (m.date === auj && m.heure > maint)); }).slice(0, 40);
  var regles = null;
  try { regles = lireReglesOrdo_().regles; } catch (e) { console.error('sacristie règles', e); }
  return {
    le: new Date().toISOString(),
    aujourdhui: auj,
    pretres: SAC_PRETRES,
    messes: messes.filter(function (m) { return m.date <= finAff; }),
    intentions: lignes.filter(function (i) { return i.statut === 'valide' && i.date_messe <= finAff; }).map(sacIntention_),
    libres: libres,
    regles: regles,
    message: sacMsgEssayer_()
  };
}

/** « J'ai célébré » (prêtre choisi), ou annulation (celebrant vide), pour une intention de ces derniers jours. */
function sacristieCelebrer_(p) {
  var it = intLire_(p.id);
  var auj = aujourdhui_();
  if (it.statut !== 'valide' || it.date_messe < ajouterJours_(auj, -3) || it.date_messe > auj) throw erreur_('INVALIDE', 'Cette intention ne peut pas être déclarée ici.');
  var cle = p.celebrant ? sacPretre_(p.celebrant) : null;
  var r = intMaj_(it.id, { celebrant: cle, celebre_le: cle ? new Date().toISOString() : null });
  journaliser_(SAC_SESSION, cle ? 'Messe déclarée célébrée (sacristie)' : 'Déclaration de célébration annulée (sacristie)', r.nom_intention + ' — ' + r.date_messe);
  return sacIntention_(r);
}

/** Nouvelle intention d'une personne venue à la sacristie : sur une messe libre de l'agenda, validée directement. */
function sacristieAjouter_(p) {
  var date = intDate_(p.date), heure = intHeure_(p.heure), auj = aujourdhui_();
  if (date < auj || date > ajouterJours_(auj, SAC_JOURS_LIBRES)) throw erreur_('INVALIDE', 'Date hors des messes proposées.');
  var existe = sacMesses_(date, date).some(function (m) { return m.heure === heure; });
  if (!existe) throw erreur_('INVALIDE', 'Pas de messe à cette heure dans l’agenda.');
  var en = sb_('get', '/rest/v1/intentions?select=id&statut=eq.en_attente&date_messe=eq.' + date + '&heure_messe=eq.' + encodeURIComponent(heure));
  if (en && en.length) throw erreur_('DOUBLON', 'Une demande est déjà en attente pour cette messe.');
  var r = ecrireIntention_({ date_messe: date, heure_messe: heure, nom_intention: sacTexte_(p.texte), type_intention: sacType_(p.type),
    nom_donateur: 'Sacristie', commentaire: 'Saisie sur l’écran de la sacristie' }, SAC_SESSION);
  try { CacheService.getScriptCache().remove('int_app_messes'); } catch (e) {}
  return sacIntention_(r);
}

/** Messe privée : intention tapée sur place, date et heure choisies (30 derniers jours), aussitôt déclarée célébrée. */
function sacristiePrivee_(p) {
  var date = intDate_(p.date), heure = intHeure_(p.heure), auj = aujourdhui_();
  if (date > auj || date < ajouterJours_(auj, -30)) throw erreur_('INVALIDE', 'Date invalide pour une messe privée.');
  var cle = sacPretre_(p.celebrant);
  var r = ecrireIntention_({ date_messe: date, heure_messe: heure, nom_intention: sacTexte_(p.texte), type_intention: sacType_(p.type),
    nom_donateur: 'Sacristie', commentaire: 'Messe privée déclarée sur l’écran de la sacristie', google_event_id: 'prive' }, SAC_SESSION);
  r = intMaj_(r.id, { celebrant: cle, celebre_le: new Date().toISOString() });
  journaliser_(SAC_SESSION, 'Messe privée déclarée (sacristie)', r.nom_intention + ' — ' + date + ' ' + heure);
  return sacIntention_(r);
}


// ─── Message à la sacristie (envoyé depuis l'appli, affiché tout de suite sur la tablette par Supabase Realtime) ───
// Table « sacristie_message » : la dernière ligne est le message affiché ; un texte vide l'efface.

function sacMsgLire_() {
  var l = sb_('get', '/rest/v1/sacristie_message?select=id,texte,auteur,cree_le&order=id.desc&limit=1') || [];
  return l[0] || null;
}

function sacMsgEnvoyer_(p, s) {
  var texte = String((p && p.texte) || '').trim().slice(0, 300);
  var r = sbEcrire_('post', '/rest/v1/sacristie_message', { texte: texte, auteur: (s && s.nom) || '' });
  journaliser_(s, texte ? 'Message envoyé à la sacristie' : 'Message de la sacristie effacé', texte);
  return r[0];
}

function sacMsgEssayer_() { try { return sacMsgLire_(); } catch (e) { return null; } }


// ─── Rapport de la tablette (envoyé avec chaque demande d'état, toutes les 10 minutes) ───
var SAC_HORS_LIGNE_MIN = 60;   // signalée hors ligne après une heure sans nouvelles

function sacRapportEcrire_(r) {
  if (!r || typeof r !== 'object') r = {};
  var x = { le: new Date().toISOString(),
    batterie: typeof r.batterie === 'number' ? Math.round(Math.max(0, Math.min(100, r.batterie))) : null,
    charge: typeof r.charge === 'boolean' ? r.charge : null,
    veille: !!r.veille, version: String(r.version || '').slice(0, 40) };
  try { props_().setProperty('SACRISTIE_RAPPORT', JSON.stringify(x)); } catch (e) {}
}

function sacRapportLire_() {
  var r = json2_(props_().getProperty('SACRISTIE_RAPPORT') || '', null);
  var minutes = r && r.le ? Math.round((Date.now() - new Date(r.le).getTime()) / 60000) : null;
  return { rapport: r, minutes: minutes, horsLigne: minutes === null || minutes > SAC_HORS_LIGNE_MIN, seuil: SAC_HORS_LIGNE_MIN };
}


// ─── Calendrier du mois (deuxième écran de la tablette) ───
// Événements de l'agenda public du mois (messes, célébrations, autres) et messes ayant une intention. Jamais de nom.
var SAC_SACREMENTS = /bapt[eê]me|mariage|obs[eè]ques|fun[eé]railles|confirmation|premi[eè]re communion/i;

function sacristieMois_(p) {
  var m = String((p && p.mois) || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) throw erreur_('INVALIDE', 'Mois invalide.');
  var an = +m[1], mo = +m[2];
  var debut = m[1] + '-' + m[2] + '-01';
  var fin = Utilities.formatDate(new Date(an, mo, 0, 12), 'Europe/Paris', 'yyyy-MM-dd');
  var auj = aujourdhui_();
  if (fin < ajouterJours_(auj, -62) || debut > ajouterJours_(auj, 400)) throw erreur_('INVALIDE', 'Mois hors de la période proposée.');
  var evts = evenementsAgendaApi_(ajouterJours_(debut, -1) + 'T12:00:00Z', ajouterJours_(fin, 1) + 'T12:00:00Z').map(function (e) {
    var dt = e.start.dateTime || '', titre = String(e.summary || '').slice(0, 80);
    return { date: dt ? dt.slice(0, 10) : e.start.date, heure: dt ? dt.slice(11, 16) : '', titre: titre,
      type: dt && estMesseAgenda_(e) ? 'messe' : SAC_SACREMENTS.test(titre) ? 'celebration' : 'autre' };
  }).filter(function (e) { return e.date >= debut && e.date <= fin; })
    .sort(function (a, b) { return (a.date + (a.heure || '00:00')).localeCompare(b.date + (b.heure || '00:00')); });
  var ints = sb_('get', '/rest/v1/intentions?select=date_messe,heure_messe&date_messe=gte.' + debut + '&date_messe=lte.' + fin + '&statut=in.(valide,en_attente)') || [];
  return { mois: m[1] + '-' + m[2], evenements: evts,
    intentions: ints.map(function (i) { return i.date_messe + ' ' + String(i.heure_messe || '').slice(0, 5); }) };
}
