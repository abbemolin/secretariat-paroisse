/**
 * Livret de messe de mariage (dossiers de mariage).
 *
 * Le modèle est un fichier Word gardé dans le Drive (dossier « Modèles ») ; il se remplace dans Réglages → Modèles.
 * Tant qu'aucun modèle n'y a été déposé, l'appli se sert de celui qu'elle embarque (app/public/modeles/livret-mariage.docx).
 * L'appli pré-remplit le Word (prénoms, date, église du dossier : champs liés du modèle) et l'envoie ici pour l'envoi par mail.
 *
 * Étapes du dossier : « Livret de messe envoyé » (cochée à l'envoi) et « Livret de messe validé » (cochée à la main après relecture).
 * Rappel dans « À traiter » : livret envoyé, pas validé, à moins de LIVRET_MARIAGE_MOIS mois du mariage
 * (et au moins LIVRET_MARIAGE_JOURS jours après l'envoi).
 */
var LIVRET_MARIAGE_MOIS = 6;
var LIVRET_MARIAGE_JOURS = 21;
var LIVRET_MARIAGE_MAX = 8 * 1024 * 1024;
var LIVRET_MARIAGE_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
var LIVRET_MARIAGE_MAIL = {
  objet: 'Votre livret de messe de mariage',
  corps: 'Chers {fiance} et {fiancee},\n\nVoici le livret de votre Messe de mariage : tout est expliqué sur sa première page. ' +
    'Quand il sera prêt, renvoyez-le-moi en réponse à ce message, pour une dernière vérification avant l\'impression.\n\n' +
    'Avec l\'assurance de nos prières à toutes vos intentions,'
};

function livretMariageStock_() { return json2_(props_().getProperty('LIVRET_MARIAGE'), {}); }

/** Réglages du livret : modèle en service (ou null : celui de l'appli), texte du mail, délai. */
function livretMariageReglages_() {
  var r = livretMariageStock_(), m = r.mail || {};
  return {
    modele: r.modele ? { nom: r.modele.nom, taille: r.modele.taille, maj_le: r.modele.maj_le, maj_par: r.modele.maj_par } : null,
    objet: m.objet != null ? m.objet : LIVRET_MARIAGE_MAIL.objet,
    corps: m.corps != null ? m.corps : LIVRET_MARIAGE_MAIL.corps,
    modifie: !!r.mail, mois: LIVRET_MARIAGE_MOIS
  };
}

/** Un fichier Word : nom en .docx et archive zip (« PK », soit « UEsDB » en base 64). */
function livretMariageFichier_(f) {
  f = f || {};
  if (!/\.docx$/i.test(String(f.nom || '')) || !/^UEsDB/.test(String(f.base64 || ''))) throw erreur_('INVALIDE', 'Le livret doit être un fichier Word (.docx).');
  var octets = Utilities.base64Decode(f.base64);
  if (octets.length > LIVRET_MARIAGE_MAX) throw erreur_('TROP_GROS', 'Fichier trop volumineux (8 Mo au plus).');
  return Utilities.newBlob(octets, LIVRET_MARIAGE_MIME, String(f.nom).replace(/[\\/:*?"<>|]/g, '-').slice(0, 150));
}

/** Réglages → Modèles : p.livret = { objet, corps } ou { retablir: true } ; p.livretFichier = { nom, base64 } (nouveau modèle). */
function livretMariageEcrire_(p, s) {
  var r = livretMariageStock_();
  if (p.livret) {
    if (p.livret.retablir) delete r.mail;
    else r.mail = { objet: String(p.livret.objet || '').slice(0, 300), corps: String(p.livret.corps || '').slice(0, 5000) };
  }
  if (p.livretFichier) {
    var f = sousDossier_(racine_(), 'Modèles').createFile(livretMariageFichier_(p.livretFichier));
    if (r.modele && r.modele.id) { try { DriveApp.getFileById(r.modele.id).setTrashed(true); } catch (e) {} }   // l'ancien va à la corbeille du Drive (30 jours)
    r.modele = { id: f.getId(), nom: f.getName(), taille: f.getSize(), maj_le: maintenant_(), maj_par: s.nom };
  }
  props_().setProperty('LIVRET_MARIAGE', JSON.stringify(r));
  journaliser_(s, p.livretFichier ? 'Livret de mariage : modèle remplacé' : 'Livret de mariage : texte du mail modifié', p.livretFichier ? r.modele.nom : '');
}

/** Le modèle à remplir (base 64) et le texte du mail. modele = null : l'appli prend celui qu'elle embarque. */
function livretMariageModeleRoute_(p, s) {
  var res = livretMariageReglages_(), r = livretMariageStock_();
  if (res.modele && !p.sansFichier) {
    try {
      var f = DriveApp.getFileById(r.modele.id);
      if (f.isTrashed()) throw new Error('corbeille');
      res.modele.base64 = Utilities.base64Encode(f.getBlob().getBytes());
    } catch (e) { res.modele = null; res.modele_perdu = true; }   // supprimé du Drive : on revient au modèle de l'appli
  }
  return res;
}

/** Envoi du livret pré-rempli aux fiancés : p = { dossierId, a, cc, sujet, corps, signature, fichier: { nom, base64 } }. */
function livretMariageEnvoyerRoute_(p, s) {
  var d = trouverDossier_(p.dossierId);
  if (d.type !== 'mariage') throw erreur_('INVALIDE', 'Le livret de messe s\'envoie depuis un dossier de mariage.');
  var a = String(p.a || '').split(/[\s,;]+/).filter(function (m) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m); }).join(', ');
  if (!a) throw erreur_('INVALIDE', 'Destinataire manquant.');
  var blob = livretMariageFichier_(p.fichier);
  var opts = optionsEnvoi_();
  opts.htmlBody = corpsHtml_(p.corps || '', p.signature);
  opts.attachments = [blob];
  if (p.cc) opts.cc = p.cc;
  var sujet = String(p.sujet || LIVRET_MARIAGE_MAIL.objet);
  var filId = GmailApp.createDraft(a, sujet, corpsTexte_(p.corps || '', p.signature), opts).send().getThread().getId();
  lierFilAuDossier_(d.id, filId, s, 'Livret de messe envoyé → ' + a);
  verrou_(function () {
    var x = trouverDossier_(d.id), don = json2_(x.donnees, {});
    don.etapes = don.etapes || {};
    don.etapes.livret_envoye = { fait: true, date: maintenant_(), par: s.nom, libelle: 'Livret de messe envoyé' };
    don.livret = { envoye_le: maintenant_(), par: s.nom, a: a, fil: filId, envois: ((don.livret || {}).envois || 0) + 1 };
    x.donnees = JSON.stringify(don);
    x.maj_le = maintenant_(); x.maj_par = s.nom;
    ecrireLigne_('Dossiers', x);
  });
  journaliser_(s, 'Livret de mariage envoyé', d.nom + ' → ' + a);
  return dossierComplet_(trouverDossier_(d.id));
}

/** Date AAAA-MM-JJ décalée de quelques mois et jours. */
function dateDecalee_(iso, mois, jours) {
  var x = String(iso || '').slice(0, 10).split('-').map(Number);
  if (x.length !== 3 || !x[0] || !x[1] || !x[2]) return '';
  return new Date(Date.UTC(x[0], x[1] - 1 + (mois || 0), x[2] + (jours || 0), 12)).toISOString().slice(0, 10);
}

/** Livret envoyé mais pas validé, alors que le mariage est dans moins de LIVRET_MARIAGE_MOIS mois. */
function livretMariageEnRetard_(d, auj) {
  if (d.type !== 'mariage' || d.etat !== 'ouvert') return false;
  var don = json2_(d.donnees, {}), e = don.etapes || {};
  if (!(e.livret_envoye || {}).fait || (e.livret_valide || {}).fait || (e.celebration || {}).fait) return false;
  var mariage = String(d.date_celebration || (don.infos || {}).date_souhaitee || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(mariage) || mariage < auj) return false;
  var envoi = dateDecalee_((don.livret || {}).envoye_le || e.livret_envoye.date, 0, LIVRET_MARIAGE_JOURS);
  return auj >= dateDecalee_(mariage, -LIVRET_MARIAGE_MOIS, 0) && (!envoi || auj >= envoi);
}
function livretsMariageEnRetard_(dossiers) {
  var auj = aujourdhui_();
  return (dossiers || []).filter(function (d) { return livretMariageEnRetard_(d, auj); });
}
