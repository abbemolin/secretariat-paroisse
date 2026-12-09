/**
 * Formulaire « Écrire au secrétariat » du site (pages Contact, Musique sacrée…) et question à un prêtre (« Des questions ? »).
 * Le message arrive dans le Courrier de l'appli, non lu, avec l'adresse de la personne en « Répondre à » :
 * on lui répond directement depuis le Courrier.
 * Anti-robots : champ piège (site_web), 20 messages par heure au plus pour tout le site.
 * RGPD : rien n'est gardé hors de la boîte mail ; la personne accepte l'utilisation de ses données pour la réponse.
 */

var OBJETS_CONTACT = ['Faire célébrer une messe', 'Baptême, mariage, sacrements', 'Catéchisme', 'Rendez-vous avec un prêtre', 'Musique sacrée', 'Autre'];
var LIBELLE_CONTACT = 'Site web';
// Page « Des questions ? » : une question à un prêtre (libellé « Questions »)
var THEMES_QUESTION = ['Revenir à l\'Église', 'Confession', 'La messe', 'Sacrements pour adultes', 'Se former', 'Autre'];
var LIBELLE_QUESTION = 'Questions';

function recevoirContactPublic_(p) {
  p = p || {};
  if (p.site_web) return { recu: true };   // pot de miel : on ignore sans le dire
  if (!p.consentement) throw erreur_('INVALIDE', 'Merci d\'accepter l\'utilisation de vos données.');
  var t = function (v, n) { return String(v || '').replace(/\r/g, '').trim().slice(0, n); };
  var nom = t(p.nom, 120).replace(/\s+/g, ' '), email = t(p.email, 200), tel = t(p.telephone, 40), message = t(p.message, 5000);
  var question = p.type === 'question';
  var objet = question ? (THEMES_QUESTION.indexOf(p.objet) > -1 ? p.objet : '') : (OBJETS_CONTACT.indexOf(p.objet) > -1 ? p.objet : 'Autre');
  var parTel = question && p.reponse === 'telephone';
  if (!nom || !message) throw erreur_('INVALIDE', question ? 'Merci d\'indiquer votre prénom et votre question.' : 'Merci d\'indiquer votre nom et votre message.');
  if (parTel && !tel) throw erreur_('INVALIDE', 'Merci d\'indiquer votre numéro de téléphone.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw erreur_('INVALIDE', 'Adresse e-mail invalide.');
  var cache = CacheService.getScriptCache(), n = Number(cache.get('contact_n') || 0);
  if (n >= 20) throw erreur_('LIMITE', 'Trop de messages en ce moment. Merci de réessayer plus tard ou d\'écrire à ' + CONFIG.ALIAS + '.');
  cache.put('contact_n', String(n + 1), 3600);

  var page = /^\/[\w\/-]{0,80}$/.test(String(p.page || '')) ? 'https://www.croix-glorieuse.org' + p.page : '';
  var sujet = question ? '[Site] Question' + (objet ? ' – ' + objet : '') + ' – ' + nom : '[Site] ' + objet + ' – ' + nom;
  var texte = (parTel ? '☎ Souhaite être rappelé(e) au ' + tel + '\n\n' : '') + message + '\n\n——\n' + nom + '\n' + email + (tel ? '\n' + tel : '') +
    '\n\n' + (question ? 'Question posée sur la page « Des questions ? » du site' : 'Message envoyé depuis le formulaire du site' + (page ? ' (' + page + ')' : '')) +
    '. ' + (parTel ? 'Réponse souhaitée par téléphone. ' : '') + 'Répondez simplement à ce mail : la réponse part à ' + email + '.';
  var o = optionsEnvoi_();
  GmailApp.sendEmail(CONFIG.ALIAS, sujet, texte, { name: nom + ' (site)', from: o.from, replyTo: email });
  rangerContact_(sujet, question ? LIBELLE_QUESTION : LIBELLE_CONTACT);
  return { recu: true };
}

/** Le mail envoyé à soi-même reste dans « Envoyés » : on le met dans la boîte de réception, non lu, avec le libellé « Site web ». */
function rangerContact_(sujet, libelle) {
  if (typeof GmailApp.search !== 'function') return;
  try {
    Utilities.sleep(1500);
    var fils = GmailApp.search('from:me subject:"' + sujet.replace(/"/g, '') + '" newer_than:1d', 0, 1);
    if (!fils.length) return;
    libelle = libelle || LIBELLE_CONTACT;
    var l = GmailApp.getUserLabelByName(libelle) || GmailApp.createLabel(libelle);
    fils[0].moveToInbox().markUnread().addLabel(l);
  } catch (e) { /* le mail est envoyé : le rangement est un plus */ }
}
