/**
 * Demandes courtes du site (baptême, baptême d'adulte, mariage, première communion, profession de foi, confirmation).
 * Le site demande seulement l'essentiel (nom, e-mail, téléphone, prénom de l'enfant, date souhaitée, message) ;
 * pour un mariage : prénom et nom de chacun des fiancés (quatre cases), rangés dans « details ».
 * La demande arrive dans l'onglet « Formulaires » → « Demandes du site » ; le secrétariat envoie ensuite le formulaire complet
 * (bouton prérempli), dont la réponse crée le dossier. Rien ne part tout seul vers la personne.
 * Anti-robots : champ piège (site_web), 20 demandes par heure au plus pour tout le site.
 * RGPD : la demande est effacée un an après sa réception (entretien).
 */

var DEMANDES_SITE = {
  bapteme:            { concerne: 'Prénom de l\'enfant', date: true },
  catechumene:        { concerne: '', date: false },
  mariage:            { concerne: 'Prénoms des fiancés', date: true },
  premiere_communion: { concerne: 'Prénom de l\'enfant', date: false },
  profession_foi:     { concerne: 'Prénom de l\'enfant', date: false },
  confirmation_jeune: { concerne: 'Prénom du jeune', date: false },
  confirmand:         { concerne: '', date: false },
  cor_unum:           { concerne: '', date: false, cor: true }   // fraternités : la demande devient une fiche Cor Unum
};
var ROLES_COR_SITE = { membre: 'Membre d\'une fraternité', chef: 'Chef de fraternité' };
var SITUATIONS_COR_SITE = ['Seul(e)', 'En couple', 'En famille'];
var COLONNES_DEMANDES_SITE = ['id', 'formulaire', 'recu_le', 'nom', 'email', 'telephone', 'concerne', 'date_souhaitee', 'message', 'page',
  'etat', 'envoi_id', 'traite_le', 'traite_par', 'details', 'cor_id', 'dossier_id'];

function feuilleDemandesSite_() {
  var f = feuilleEsp_('DemandesSite', COLONNES_DEMANDES_SITE);
  completerColonnes_(f, COLONNES_DEMANDES_SITE);
  return f;
}
function lignesDemandesSite_() { feuilleDemandesSite_(); return lignes_('DemandesSite'); }

/** Action publique « public.demandeSite ». */
function recevoirDemandeSite_(p) {
  p = p || {};
  var cle = String(p.formulaire || ''), conf = DEMANDES_SITE[cle];
  if (!conf || !(conf.cor || FORMULAIRES_ENVOI[cle])) throw erreur_('INVALIDE', 'Demande inconnue.');
  if (p.site_web) return { recu: true };   // pot de miel
  if (!p.consentement) throw erreur_('INVALIDE', 'Merci d\'accepter l\'utilisation de vos données.');
  var t = function (v, n) { return String(v || '').replace(/\r/g, '').trim().slice(0, n); };
  var x = { id: uid_(), formulaire: cle, recu_le: maintenant_(), nom: t(p.nom, 120).replace(/\s+/g, ' '), email: t(p.email, 200).toLowerCase(),
    telephone: t(p.telephone, 40), concerne: conf.concerne ? t(p.concerne, 160).replace(/\s+/g, ' ') : '',
    date_souhaitee: conf.date ? t(p.date_souhaitee, 80) : '', message: t(p.message, 3000),
    page: /^\/[\w\/-]{0,80}$/.test(String(p.page || '')) ? String(p.page) : '', etat: 'nouvelle', envoi_id: '', traite_le: '', traite_par: '', details: '', cor_id: '' };
  if (conf.cor) {
    var prenoms = t(p.prenoms, 120).replace(/\s+/g, ' ');
    if (!prenoms) throw erreur_('INVALIDE', 'Merci d\'indiquer votre prénom.');
    x.details = JSON.stringify({ prenoms: prenoms, role: ROLES_COR_SITE[p.role] ? p.role : 'membre',
      profil: PROFILS_COR.indexOf(p.profil) > -1 ? p.profil : '', situation: SITUATIONS_COR_SITE.indexOf(p.situation) > -1 ? p.situation : '' });
  }
  if (cle === 'mariage') {   // prénom et nom de chacun des fiancés ; une page du site pas encore à jour n'envoie que « concerne »
    var fia = {}, donnes = 0;
    ['fiance_prenoms', 'fiance_nom', 'fiancee_prenoms', 'fiancee_nom'].forEach(function (k) { fia[k] = t(p[k], 80).replace(/\s+/g, ' '); if (fia[k]) donnes++; });
    if (donnes === 4) {
      if (p.qui === 'fiance' || p.qui === 'fiancee') fia.qui = p.qui;   // qui remplit : le téléphone et l'e-mail de la demande sont les siens
      x.details = JSON.stringify(fia);
      x.concerne = fia.fiance_prenoms + ' et ' + fia.fiancee_prenoms;
      if (!x.nom) x.nom = fia.fiance_prenoms + ' ' + fia.fiance_nom + ' et ' + fia.fiancee_prenoms + ' ' + fia.fiancee_nom;
    } else if (donnes || !x.concerne) throw erreur_('INVALIDE', 'Merci d\'indiquer le prénom et le nom de chacun des fiancés.');
  }
  if (!x.nom || !x.telephone) throw erreur_('INVALIDE', 'Merci d\'indiquer votre nom et votre téléphone.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.email)) throw erreur_('INVALIDE', 'Adresse e-mail invalide.');
  if (conf.concerne && !x.concerne) throw erreur_('INVALIDE', 'Merci d\'indiquer : ' + conf.concerne.toLowerCase() + '.');
  var cache = CacheService.getScriptCache(), n = Number(cache.get('public_n') || 0);
  if (n >= 20) throw erreur_('LIMITE', 'Trop de demandes en ce moment. Merci de réessayer plus tard ou d\'écrire à ' + CONFIG.ALIAS + '.');
  cache.put('public_n', String(n + 1), 3600);
  verrou_(function () { feuilleDemandesSite_(); ecrireLigne_('DemandesSite', x); });
  var nomF = nomDemandeSite_(x), qui = x.concerne ? x.concerne + ' (' + x.nom + ')' : x.nom;
  if (conf.cor) qui = json2_(x.details, {}).prenoms + ' ' + x.nom;
  journaliser_(null, 'Demande reçue (site)', nomF + ' – ' + qui);
  lignes_('Utilisateurs').filter(estActif_).forEach(function (u) {
    var s = { uid: u.id, role: u.role, acces: accesDe_(u) };
    try { if (u.role !== 'admin' && !peutLireDemande_(s, cle)) return; } catch (e) { /* droits illisibles : on prévient */ }
    notifier_(u.id, 'Nouvelle demande du site : ' + nomF, qui, '#/formulaires');
  });
  if (DEMANDES_SITE_MAIL.indexOf(cle) > -1) {
    try { mailDemandeSite_(x, conf, nomF); } catch (e) { journaliser_(null, 'Demande reçue (site) : e-mail non envoyé', String(e && e.message || e)); }
  }
  return { recu: true };
}

/**
 * Baptême (enfant), baptême d'adulte et mariage : en plus de l'onglet « Demandes du site »,
 * un e-mail détaillé au secrétariat (libellé « Site web », « Répondre » écrit au demandeur)
 * et un accusé de réception au demandeur.
 */
var DEMANDES_SITE_MAIL = ['bapteme', 'catechumene', 'mariage'];
function mailDemandeSite_(x, conf, nomF) {
  var o = optionsEnvoi_();
  var sujet = '[Site] ' + nomF + ' – ' + (x.concerne ? x.concerne + ' (' + x.nom + ')' : x.nom);
  var lignes = [nomF + ' reçue sur le site', ''];
  if (conf.concerne) lignes.push(conf.concerne + ' : ' + x.concerne);
  lignes.push('Nom : ' + x.nom, 'Téléphone : ' + x.telephone, 'E-mail : ' + x.email);
  if (conf.date) lignes.push('Date souhaitée : ' + (x.date_souhaitee || '—'));
  if (x.message) lignes.push('', 'Message :', x.message);
  lignes.push('', '——', 'La demande est aussi dans l\'appli, onglet Formulaires → « Demandes du site », d\'où l\'on ' + (x.formulaire === 'mariage' ? 'ouvre le dossier (le lien des fiancés part ensuite).' : 'envoie le formulaire complet.'),
    'Répondez simplement à ce mail : la réponse part à ' + x.email + '.');
  GmailApp.sendEmail(CONFIG.ALIAS, sujet, lignes.join('\n'), { name: x.nom + ' (site)', from: o.from, replyTo: x.email });
  rangerContact_(sujet, LIBELLE_CONTACT);
  if (MailApp.getRemainingDailyQuota() < 1) return;
  var quoi = { bapteme: 'de baptême' + (x.concerne ? ' pour ' + x.concerne : ''), catechumene: 'de baptême', mariage: 'de mariage' }[x.formulaire] || '';
  var suite = x.formulaire === 'mariage' ? 'La paroisse vous recontactera prochainement ; vous recevrez ensuite par e-mail un lien pour compléter votre dossier.'
    : 'Le secrétariat vous enverra prochainement par e-mail le formulaire complet à remplir.';
  var t = 'Bonjour,\n\nNous avons bien reçu votre demande ' + quoi + '. ' + suite + '\n\n' +
    'Pour toute question, il vous suffit de répondre à ce message.';
  GmailApp.sendEmail(x.email, 'Votre demande ' + quoi + ' – paroisse La Croix glorieuse', corpsTexte_(t, 'paroisse'),
    { name: o.name, from: o.from, htmlBody: corpsHtml_(t, 'paroisse') });
}

function nomDemandeSite_(x) {
  if (x.formulaire === 'cor_unum') return 'Cor Unum : ' + (ROLES_COR_SITE[json2_(x.details, {}).role] || 'inscription').toLowerCase();
  return (FORMULAIRES_ENVOI[x.formulaire] || {}).nom || x.formulaire;
}
function peutLireDemande_(s, cle) {
  if (s.role === 'admin') return true;
  if (cle === 'cor_unum') return peutLire_(s, 'cor_unum');
  var f = FORMULAIRES_ENVOI[cle];
  return !!f && peutLire_(s, 'dossiers', f.sorte);
}
function peutTraiterDemande_(s, cle) {
  if (s.role === 'admin') return true;
  if (cle === 'cor_unum') return peutModifier_(s, 'cor_unum');
  return peutEnvoyer_(s, cle);
}
function demandeSitePublique_(x, envois) {
  var e = x.envoi_id ? envois[x.envoi_id] : null;
  return { id: x.id, formulaire: x.formulaire, formulaire_nom: nomDemandeSite_(x), details: json2_(x.details, null), cor_id: x.cor_id || '', dossier_id: x.dossier_id || '',
    libelle_concerne: (DEMANDES_SITE[x.formulaire] || {}).concerne || '', recu_le: x.recu_le, nom: x.nom, email: x.email, telephone: x.telephone,
    concerne: x.concerne, date_souhaitee: x.date_souhaitee, message: x.message, page: x.page, etat: x.etat || 'nouvelle',
    traite_le: x.traite_le, traite_par: x.traite_par,
    envoi: e ? { envoye_le: e.envoye_le, rempli_le: e.rempli_le, relances: Number(e.relances || 0), dossier_ids: json2_(e.dossier_ids, []) } : null };
}
/** Demandes visibles par l'utilisateur (sortes de dossiers qu'il peut lire), les plus récentes d'abord. */
function demandesSiteVisibles_(s) {
  if (!db_().getSheetByName('DemandesSite')) return [];
  var envois = {};
  if (db_().getSheetByName('Envois')) lignes_('Envois').forEach(function (e) { envois[e.id] = e; });
  return lignes_('DemandesSite').filter(function (x) { return peutLireDemande_(s, x.formulaire); }).sort(function (a, b) { return String(b.recu_le).localeCompare(String(a.recu_le)); }).slice(0, 300)
    .map(function (x) { return demandeSitePublique_(x, envois); });
}
/** Après l'envoi du formulaire complet depuis une demande. */
function lierDemandeSite_(id, envoiId, s) {
  if (!id) return;
  verrou_(function () {
    var x = lignesDemandesSite_().filter(function (y) { return y.id === id; })[0];
    if (!x) return;
    x.etat = 'envoye'; x.envoi_id = envoiId; x.traite_le = maintenant_(); x.traite_par = s.nom;
    ecrireLigne_('DemandesSite', x);
  });
}
/**
 * « Ouvrir le dossier » depuis une demande du site (mariage) : la demande est contrôlée avant la création
 * du dossier (creerDossier_), puis reliée à lui.
 */
function demandePourDossier_(id, type, s) {
  var x = lignesDemandesSite_().filter(function (y) { return y.id === id; })[0];
  if (!x) throw erreur_('INTROUVABLE', 'Demande introuvable.');
  if ((FORMULAIRES_ENVOI[x.formulaire] || {}).sorte !== type) throw erreur_('INVALIDE', 'Cette demande ne correspond pas à ce type de dossier.');
  if (!peutLireDemande_(s, x.formulaire)) throw interdit_('Vous n\'avez pas accès à ces demandes.');
  if (x.dossier_id) throw erreur_('INVALIDE', 'Le dossier de cette demande est déjà ouvert.');
  return x;
}
function lierDemandeDossier_(id, dossierId, s) {
  verrou_(function () {
    var x = lignesDemandesSite_().filter(function (y) { return y.id === id; })[0];
    if (!x) return;
    x.etat = 'envoye'; x.dossier_id = dossierId; x.traite_le = maintenant_(); x.traite_par = s.nom;
    ecrireLigne_('DemandesSite', x);
  });
}
/** « Écarter » (doublon, demande sans suite) ou « Remettre » une demande. */
function classerDemandeSiteRoute_(p, s) {
  verrou_(function () {
    var x = lignesDemandesSite_().filter(function (y) { return y.id === p.id; })[0];
    if (!x) throw erreur_('INTROUVABLE', 'Demande introuvable.');
    if (!peutTraiterDemande_(s, x.formulaire)) throw interdit_('Vous n\'avez pas accès à ces demandes.');
    if (p.remettre) { x.etat = x.envoi_id || x.cor_id || x.dossier_id ? 'envoye' : 'nouvelle'; }
    else { x.etat = 'ecartee'; x.traite_le = maintenant_(); x.traite_par = s.nom; }
    ecrireLigne_('DemandesSite', x);
  });
  return listerFormulairesRoute_(p, s);
}
/** Cor Unum : la demande du site devient une fiche de l'année (à placer ensuite dans une fraternité). */
function demandeVersCorRoute_(p, s) {
  var fiche = null;
  verrou_(function () {
    var x = lignesDemandesSite_().filter(function (y) { return y.id === p.id; })[0];
    if (!x || x.formulaire !== 'cor_unum') throw erreur_('INTROUVABLE', 'Demande introuvable.');
    if (!peutTraiterDemande_(s, 'cor_unum')) throw interdit_('Vous n\'avez pas accès à Cor Unum.');
    if (x.cor_id) throw erreur_('INVALIDE', 'La fiche Cor Unum est déjà créée.');
    var d = json2_(x.details, {});
    feuilleCor_();
    fiche = { id: uid_(), annee: anneeScolaire_(), cree_le: maintenant_(), sources: '["site"]',
      nom: x.nom, prenoms: d.prenoms || '',
      email: x.email, telephone: x.telephone, adresse: '', profils: JSON.stringify(d.profil ? [d.profil] : []), situation: d.situation || '',
      deja_participe: '', rester: '', chef_indique: '', chef_possible: d.role === 'chef' ? 'Oui' : '', souhait: '', groupe_service: '',
      equipe_id: '', equipe_proposee: '', statut: 'actif', note: ['Demande du site du ' + dateFr_(x.recu_le) + '.', x.message].filter(Boolean).join('\n'),
      maj_le: maintenant_(), maj_par: s.nom };
    ecrireLigne_('CorUnum', fiche);
    x.etat = 'envoye'; x.cor_id = fiche.id; x.traite_le = maintenant_(); x.traite_par = s.nom;
    ecrireLigne_('DemandesSite', x);
  });
  journaliser_(s, 'Cor Unum : inscription (site)', fiche.prenoms + ' ' + fiche.nom);
  return listerFormulairesRoute_(p, s);
}
function entretienDemandesSite_() {
  if (!db_().getSheetByName('DemandesSite')) return;
  var limite = new Date(Date.now() - 365 * 86400000).toISOString(), n = 0;
  verrou_(function () {
    lignes_('DemandesSite').slice().reverse().forEach(function (x) { if (String(x.recu_le) < limite) { feuille_('DemandesSite').deleteRow(x._ligne); n++; } });
    oublierLignes_('DemandesSite');
  });
  if (n) journaliser_(null, 'Demandes du site de plus d\'un an effacées', String(n));
}
var EMPREINTE_DemandesSite = '9189dcf939';   // version de ce fichier, écrite par outils/maj-verification.js : ne pas modifier
