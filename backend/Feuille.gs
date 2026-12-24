/**
 * Feuille de messe (tuile « Annonces et newsletter ») : la feuille est composée dans l'appli (aperçu modifiable, puis Word).
 * Le serveur garde seulement :
 *   FM_BROUILLONS : la feuille en cours de chaque dimanche (chants choisis, textes corrigés, annonces, calendrier), partagée ;
 *   les paroles des chants « texte entier » : fichier « chants-textes.json » du dossier « Feuilles de messe » du Drive paroisse.
 *     Elles ne sont pas dans le dépôt (public) : la plupart de ces cantiques sont sous droits.
 */
var FM_GARDEES = 8;                 // feuilles gardées
var FM_TAILLE_MAX = 200000;         // caractères par feuille
var FM_DOSSIER = '1UVrlxD7_k2QntTykjM4eEtVLmMwFO6VD';   // « Feuilles de messe » (propriété DOSSIER_FEUILLES_MESSE pour en changer)
var FM_FICHIER_CHANTS = 'chants-textes.json';

function dateFeuille_(d) {
  d = String(d || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw erreur_('INVALIDE', 'Date invalide.');
  return d;
}
function lireFeuilleMesse_(p) {
  var date = dateFeuille_(p.date);
  var m = json2_(props_().getProperty('FM_BROUILLONS'), {});
  return { date: date, brouillon: m[date] || null, dates: Object.keys(m).sort() };
}
function ecrireFeuilleMesse_(p, s) {
  var date = dateFeuille_(p.date);
  return verrou_(function () {
    var m = json2_(props_().getProperty('FM_BROUILLONS'), {});
    if (p.effacer) delete m[date];
    else {
      if (!p.feuille || typeof p.feuille !== 'object') throw erreur_('INVALIDE', 'Feuille vide.');
      if (JSON.stringify(p.feuille).length > FM_TAILLE_MAX) throw erreur_('INVALIDE', 'La feuille est trop longue pour être enregistrée.');
      m[date] = { feuille: p.feuille, par: s.nom, le: maintenant_() };
    }
    var cles = Object.keys(m).sort();
    while (cles.length > FM_GARDEES) delete m[cles.shift()];
    props_().setProperty('FM_BROUILLONS', JSON.stringify(m));
    return m[date] ? { par: m[date].par, le: m[date].le } : null;
  });
}
/** Paroles des chants « texte entier » : { titre: { refrain: [..], couplets: [..], nonum?, pairs? } }. Vide si le fichier manque. */
function chantsFeuilleMesse_() {
  var cache = CacheService.getScriptCache(), morceaux = [], i, x;
  var n = Number(cache.get('FM_CHANTS_N') || 0);
  for (i = 0; i < n; i++) { x = cache.get('FM_CHANTS_' + i); if (x == null) { morceaux = null; break; } morceaux.push(x); }
  var texte = n && morceaux ? morceaux.join('') : null;
  if (texte == null) {
    var dossier = DriveApp.getFolderById(proprietesReelles_().getProperty('DOSSIER_FEUILLES_MESSE') || FM_DOSSIER);
    var it = dossier.getFilesByName(FM_FICHIER_CHANTS);
    if (!it.hasNext()) return { textes: {}, absent: true };
    texte = it.next().getBlob().getDataAsString('UTF-8');
    try {
      var parts = []; for (i = 0; i < texte.length; i += 90000) parts.push(texte.substr(i, 90000));
      var o = { FM_CHANTS_N: String(parts.length) }; parts.forEach(function (t, k) { o['FM_CHANTS_' + k] = t; });
      cache.putAll(o, 600);
    } catch (e) { /* trop gros pour le cache : relu à chaque fois */ }
  }
  var j = json2_(texte, null);
  if (!j || typeof j !== 'object') throw erreur_('INVALIDE', 'Le fichier « ' + FM_FICHIER_CHANTS + ' » du Drive est illisible.');
  return { textes: j };
}
