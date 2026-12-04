/**
 * Livret de chant (toute l'équipe).
 *
 * Les partitions et les textes sont lus par l'appli dans les données publiques de l'AppMesse (data/livret/).
 * Le serveur ne garde que :
 *   - les livrets enregistrés (réglages et choix de pièces, pas le PDF) : Stockage LIVRETS ;
 *   - les partitions validées pour une messe (« messeId|partie » → id GregoBase), partagées : Stockage LIVRET_CHOIX ;
 * et fait les envois : PDF rangé dans le Drive (Partage/Livrets), PDF envoyé à un groupe de contacts.
 */

var LIVRETS_MAX = 300;

function livretsTous_() { return json2_(props_().getProperty('LIVRETS'), []); }

/** Liste des livrets (sans le détail des pièces), du plus récent au plus ancien. */
function listerLivrets_() {
  return livretsTous_().map(function (l) {
    return { id: l.id, titre: l.titre, messeId: l.messeId, date: l.date || '', maj_le: l.maj_le, maj_par: l.maj_par, pdf: l.pdf || '' };
  }).sort(function (a, b) { return String(b.maj_le).localeCompare(String(a.maj_le)); });
}

function lireLivret_(p) {
  var l = livretsTous_().filter(function (x) { return x.id === p.id; })[0];
  if (!l) throw erreur_('INTROUVABLE', 'Livret introuvable.');
  return l;
}

/** Crée ou met à jour un livret ; renvoie son id. */
function ecrireLivret_(p, s) {
  var l = p.livret || {};
  if (!l.messeId) throw erreur_('INVALIDE', 'Livret sans messe.');
  var texte = JSON.stringify(l);
  if (texte.length > 60000) throw erreur_('INVALIDE', 'Livret trop volumineux.');
  var id = null;
  verrou_(function () {
    var tous = livretsTous_();
    l.id = l.id || Utilities.getUuid();
    l.maj_le = maintenant_();
    l.maj_par = s.nom;
    tous = tous.filter(function (x) { return x.id !== l.id; });
    tous.unshift(l);
    props_().setProperty('LIVRETS', JSON.stringify(tous.slice(0, LIVRETS_MAX)));
    id = l.id;
  });
  journaliser_(s, 'Livret de chant enregistré', l.titre || l.messeId);
  return { id: id };
}

function supprimerLivret_(p, s) {
  verrou_(function () {
    props_().setProperty('LIVRETS', JSON.stringify(livretsTous_().filter(function (x) { return x.id !== p.id; })));
  });
  journaliser_(s, 'Livret de chant supprimé', p.id);
  return true;
}

/** Partitions validées : { "Commune/C10a|Offertorium": 843, … } */
function lireChoixLivret_() { return json2_(props_().getProperty('LIVRET_CHOIX'), {}); }

function ecrireChoixLivret_(p, s) {
  var cle = String(p.cle || ''), id = Number(p.gabc);
  if (!/^[\w\/-]+\|\w+$/.test(cle) || !(id > 0)) throw erreur_('INVALIDE', 'Choix invalide.');
  var tous = null;
  verrou_(function () {
    tous = lireChoixLivret_();
    tous[cle] = id;
    props_().setProperty('LIVRET_CHOIX', JSON.stringify(tous));
  });
  return tous;
}

function nomPdfLivret_(nom) {
  var n = String(nom || 'Livret de chant').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  return /\.pdf$/i.test(n) ? n : n + '.pdf';
}

/** Range le PDF dans Partage/Livrets (remplace un fichier du même nom). */
function livretVersDrive_(p, s) {
  if (!p.base64) throw erreur_('INVALIDE', 'PDF manquant.');
  var dossier = sousDossier_(sousDossier_(racine_(), 'Partage'), 'Livrets');
  var nom = nomPdfLivret_(p.nom);
  var it = dossier.getFilesByName(nom);
  while (it.hasNext()) it.next().setTrashed(true);
  var f = dossier.createFile(Utilities.newBlob(Utilities.base64Decode(p.base64), 'application/pdf', nom));
  if (p.livretId) {
    verrou_(function () {
      var tous = livretsTous_();
      tous.forEach(function (l) { if (l.id === p.livretId) l.pdf = f.getUrl(); });
      props_().setProperty('LIVRETS', JSON.stringify(tous));
    });
  }
  journaliser_(s, 'Livret de chant rangé dans le Drive', nom);
  return { id: f.getId(), url: f.getUrl(), nom: nom, dossier: dossier.getUrl() };
}

/** Groupes de contacts pour l'envoi (toute l'équipe). */
function groupesLivret_() {
  return groupesContacts_().filter(function (g) { return g.nb > 0; });
}

/** Envoie le PDF en pièce jointe à un groupe de contacts (copie cachée), depuis l'adresse du secrétariat. */
function envoyerLivret_(p, s) {
  if (!p.base64) throw erreur_('INVALIDE', 'PDF manquant.');
  if (!p.groupe) throw erreur_('INVALIDE', 'Choisissez un groupe.');
  var a = adressesEnvoi_({ groupe: p.groupe }), emails = a.emails;
  if (!emails.length) throw erreur_('INVALIDE', 'Aucune adresse e-mail dans ce groupe.');
  if (emails.length > ENVOI_GMAIL_MAX) throw erreur_('INVALIDE', 'Plus de ' + ENVOI_GMAIL_MAX + ' destinataires : rangez le PDF dans le Drive et envoyez plutôt le lien.');
  var quota = MailApp.getRemainingDailyQuota();
  if (emails.length + 1 > quota) throw erreur_('QUOTA', 'Quota Gmail insuffisant aujourd\'hui : ' + quota + ' destinataires restants.');
  if (p.essai) return { nb: emails.length, sans: a.sans };
  var opts = optionsEnvoi_();
  var corps = String(p.corps || '');
  // signature « Paroisse » si elle existe
  var sig = p.signature || (listerSignatures_().filter(function (x) { return /paroisse/i.test(x.nom); })[0] || {}).cle || '';
  opts.htmlBody = corpsHtml_(corps, sig, []);
  opts.attachments = [Utilities.newBlob(Utilities.base64Decode(p.base64), 'application/pdf', nomPdfLivret_(p.nom))];
  opts.bcc = emails.join(',');
  GmailApp.sendEmail(CONFIG.ALIAS, String(p.sujet || 'Livret de chant'), corpsTexte_(corps, sig, []), opts);
  journaliser_(s, 'Livret de chant envoyé', (p.sujet || '') + ' → ' + emails.length + ' destinataires');
  return { nb: emails.length, sans: a.sans };
}
