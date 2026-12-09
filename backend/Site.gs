/**
 * Tuile « Site » : éditeur du site croix-glorieuse.org.
 *
 * Le site est fait de fichiers de contenu (contenu/*.json) dans le dépôt GitHub SITE_DEPOT ; GitHub le reconstruit
 * à chaque envoi (≈ 1 minute). L'appli lit le contenu publié directement sur le site (/_contenu/tout.json).
 *
 * Le serveur garde :
 *   - les BROUILLONS partagés (un fichier JSON par élément dans le Drive : « Site – brouillons »),
 *     et leur index (Stockage SITE_INDEX : { brouillons: { chemin: {...} }, verrous: { chemin: {...} } }) ;
 *   - les VERROUS (une personne modifie un élément ; les autres sont avertis et peuvent reprendre la main) ;
 *   - la PUBLICATION : un seul envoi (commit) pour tous les éléments cochés ;
 *   - l'envoi des PHOTOS et FICHIERS dans le dépôt (images/, fichiers/), l'accès au Drive de la paroisse,
 *     la vérification des liens externes.
 *
 * « chemin » = chemin du fichier sous contenu/ sans « .json » : site, accueil, phototheque, images,
 * pages/<adresse>, articles/<adresse>, blocs/<id>, corbeille/<id>.
 */
var SITE_DEPOT = 'abbemolin/site-croix-glorieuse';
var SITE_BRANCHE = 'main';
var SITE_URL = 'https://nouveau.croix-glorieuse.org';
var SITE_VERROU_MIN = 20;   // un verrou sans activité depuis 20 minutes est libre

function siteChemin_(c) {
  c = String(c || '').trim();
  if (!/^(site|accueil|phototheque|images|(pages|articles|blocs|corbeille)\/[a-z0-9][a-z0-9-]{0,80})$/.test(c)) throw erreur_('VALIDATION', 'Élément du site inconnu : ' + c);
  return c;
}
function siteIndex_() { var x = json2_(props_().getProperty('SITE_INDEX'), null) || {}; x.brouillons = x.brouillons || {}; x.verrous = x.verrous || {}; return x; }
function siteIndexEcrire_(x) { props_().setProperty('SITE_INDEX', JSON.stringify(x)); }
function siteDossier_() {
  var P = PropertiesService.getScriptProperties(), id = P.getProperty('SITE_DOSSIER');
  if (id) try { return DriveApp.getFolderById(id); } catch (e) { /* recréé plus bas */ }
  var d = racine_().createFolder('Site – brouillons');
  P.setProperty('SITE_DOSSIER', d.getId());
  return d;
}
function verrouActif_(v) { return v && (Date.now() - new Date(v.le).getTime()) < SITE_VERROU_MIN * 60000; }

/** État : brouillons (qui, quand), verrous actifs, réglages. */
function siteEtat_(p, s) {
  var x = siteIndex_(), verrous = {};
  Object.keys(x.verrous).forEach(function (c) { if (verrouActif_(x.verrous[c])) verrous[c] = x.verrous[c]; });
  return { brouillons: x.brouillons, verrous: verrous, moi: s.uid, depot: SITE_DEPOT, url: SITE_URL, cle_ok: !!siteCle_() };
}

/** Contenu d'un brouillon (ou null). */
function siteLire_(p) {
  var c = siteChemin_(p.chemin), b = siteIndex_().brouillons[c];
  if (!b) return null;
  try { return { contenu: JSON.parse(DriveApp.getFileById(b.fichier).getBlob().getDataAsString('UTF-8')), par: b.par_nom, le: b.le }; }
  catch (e) { return null; }
}
/** Plusieurs brouillons d'un coup : { chemin: contenu }. */
function siteLireTous_(p) {
  var x = siteIndex_(), r = {};
  (p.chemins || Object.keys(x.brouillons)).forEach(function (c) {
    var b = x.brouillons[c]; if (!b) return;
    try { r[c] = JSON.parse(DriveApp.getFileById(b.fichier).getBlob().getDataAsString('UTF-8')); } catch (e) { /* brouillon perdu : ignoré */ }
  });
  return r;
}

/** Enregistre un brouillon ; prend (ou garde) le verrou. Refuse si quelqu'un d'autre le tient, sauf « prendre ». */
function siteEcrire_(p, s) {
  var c = siteChemin_(p.chemin), texte = JSON.stringify(p.contenu === undefined ? null : p.contenu);
  if (texte.length > 4000000) throw erreur_('VALIDATION', 'Élément trop volumineux.');
  return verrou_(function () {
    var x = siteIndex_(), v = x.verrous[c];
    if (verrouActif_(v) && v.uid !== s.uid && !p.prendre) throw erreur_('VERROU', v.nom + ' modifie cet élément depuis ' + Utilities.formatDate(new Date(v.depuis || v.le), 'Europe/Paris', 'HH:mm') + '.');
    var b = x.brouillons[c], f = null;
    if (b) try { f = DriveApp.getFileById(b.fichier); f.setContent(texte); } catch (e) { f = null; }
    if (!f) f = siteDossier_().createFile(c.replace(/\//g, '__') + '.json', texte, 'application/json');
    var le = maintenant_();
    x.brouillons[c] = { fichier: f.getId(), par: s.uid, par_nom: s.nom, le: le, titre: String(p.titre || (b && b.titre) || '').slice(0, 120), supprime: p.contenu === null,
      lies: (p.lies || (b && b.lies) || []).filter(function (l) { try { return siteChemin_(l) !== c; } catch (e) { return false; } }).slice(0, 20) };
    x.verrous[c] = { uid: s.uid, nom: s.nom, le: le, depuis: (v && v.uid === s.uid && verrouActif_(v)) ? (v.depuis || v.le) : le };
    siteIndexEcrire_(x);
    return { le: le };
  });
}

/** Abandonne les modifications (le brouillon est mis à la corbeille du Drive). */
function siteAbandonner_(p, s) {
  var c = siteChemin_(p.chemin);
  return verrou_(function () {
    var x = siteIndex_(), b = x.brouillons[c];
    if (b) { try { DriveApp.getFileById(b.fichier).setTrashed(true); } catch (e) { /* déjà parti */ } delete x.brouillons[c]; }
    if (x.verrous[c] && x.verrous[c].uid === s.uid) delete x.verrous[c];
    siteIndexEcrire_(x);
    return true;
  });
}

/** Verrou : prendre (reprendre la main), garder (signe de vie), lâcher. */
function siteVerrou_(p, s) {
  var c = siteChemin_(p.chemin), a = p.action || 'garder';
  return verrou_(function () {
    var x = siteIndex_(), v = x.verrous[c], le = maintenant_();
    if (a === 'lacher') { if (v && v.uid === s.uid) delete x.verrous[c]; siteIndexEcrire_(x); return null; }
    if (verrouActif_(v) && v.uid !== s.uid && a !== 'prendre') return v;
    x.verrous[c] = { uid: s.uid, nom: s.nom, le: le, depuis: (v && v.uid === s.uid && verrouActif_(v)) ? (v.depuis || v.le) : le };
    siteIndexEcrire_(x);
    return x.verrous[c];
  });
}

// ─── GitHub ───
function siteCle_() { var P = PropertiesService.getScriptProperties(); return P.getProperty('SITE_GITHUB_CLE') || P.getProperty('GITHUB_CLE'); }
function siteGithub_(methode, chemin, corps) {
  var cle = siteCle_();
  if (!cle) throw erreur_('CONFIG', 'Clé GitHub absente : Site → Réglages.');
  var o = { method: methode, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + cle, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } };
  if (corps !== undefined) { o.contentType = 'application/json'; o.payload = JSON.stringify(corps); }
  var rep = UrlFetchApp.fetch('https://api.github.com' + chemin, o), code = rep.getResponseCode(), txt = rep.getContentText();
  if (code === 401) throw erreur_('GITHUB', 'Clé GitHub refusée (expirée ou fausse) : Site → Réglages.');
  if (code === 403 || (code === 404 && methode !== 'get')) throw erreur_('GITHUB', 'La clé GitHub n\'a pas accès au dépôt ' + SITE_DEPOT + ' (droit « Contents » en écriture).');
  if (code === 404) return null;
  if (code >= 300) throw erreur_('GITHUB', 'GitHub : erreur ' + code + ' ' + txt.slice(0, 200));
  return txt ? JSON.parse(txt) : {};
}

/** Envoie une photo ou un fichier (base64) dans le dépôt : images/… ou fichiers/…. Renvoie son adresse sur le site. */
function siteEnvoyer_(p, s) {
  var nom = String(p.nom || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);
  var dossier = p.dossier === 'fichiers' ? 'fichiers' : 'images';
  if (!nom || !/\.(webp|jpe?g|png|gif|svg|pdf|docx?|xlsx?|pptx?|mp3|odt)$/.test(nom)) throw erreur_('VALIDATION', 'Nom de fichier non accepté.');
  if (String(p.base64 || '').length > 20000000) throw erreur_('VALIDATION', 'Fichier trop lourd (15 Mo au plus).');
  var chemin = dossier + '/' + nom, existant = siteGithub_('get', '/repos/' + SITE_DEPOT + '/contents/' + chemin + '?ref=' + SITE_BRANCHE);
  if (existant && !p.remplacer) {   // même nom : un autre nom plutôt que d'écraser
    var base = nom.replace(/(\.[a-z0-9]+)$/, ''), ext = nom.slice(base.length);
    chemin = dossier + '/' + base + '-' + uid_().slice(0, 5) + ext; existant = null;
  }
  siteGithub_('put', '/repos/' + SITE_DEPOT + '/contents/' + chemin, { message: 'Site : ' + chemin + ' (envoyé par ' + s.nom + ')', content: p.base64, branch: SITE_BRANCHE, sha: existant ? existant.sha : undefined });
  return { src: '/' + chemin, brut: 'https://raw.githubusercontent.com/' + SITE_DEPOT + '/' + SITE_BRANCHE + '/' + chemin };
}

/**
 * Publie les éléments cochés en un seul envoi. Contenu null = suppression du fichier.
 * Les brouillons publiés sont retirés, les verrous lâchés, la publication notée au journal.
 */
function sitePublier_(p, s) {
  var chemins = (p.chemins || []).map(siteChemin_);
  if (!chemins.length) throw erreur_('VALIDATION', 'Rien à publier.');
  var x = siteIndex_(), contenus = siteLireTous_({ chemins: chemins }), arbre = [], titres = [];
  chemins.forEach(function (c) {
    if (!(c in contenus)) throw erreur_('VALIDATION', 'Brouillon introuvable : ' + c);
    var v = contenus[c], fichier = 'contenu/' + c + '.json';
    arbre.push(v === null ? { path: fichier, mode: '100644', type: 'blob', sha: null } : { path: fichier, mode: '100644', type: 'blob', content: JSON.stringify(v, null, 1) + '\n' });
    titres.push((x.brouillons[c] && x.brouillons[c].titre) || c);
  });
  var R = '/repos/' + SITE_DEPOT;
  var ref = siteGithub_('get', R + '/git/ref/heads/' + SITE_BRANCHE), dernier = siteGithub_('get', R + '/git/commits/' + ref.object.sha);
  var tree = siteGithub_('post', R + '/git/trees', { base_tree: dernier.tree.sha, tree: arbre });
  var msg = 'Site : ' + titres.slice(0, 6).join(', ') + (titres.length > 6 ? ' et ' + (titres.length - 6) + ' autres' : '') + ' (publié par ' + s.nom + ')';
  var commit = siteGithub_('post', R + '/git/commits', { message: msg, tree: tree.sha, parents: [ref.object.sha] });
  siteGithub_('patch', R + '/git/refs/heads/' + SITE_BRANCHE, { sha: commit.sha });
  verrou_(function () {
    var y = siteIndex_();
    chemins.forEach(function (c) {
      var b = y.brouillons[c];
      if (b) { try { DriveApp.getFileById(b.fichier).setTrashed(true); } catch (e) { /* ignoré */ } delete y.brouillons[c]; }
      delete y.verrous[c];
    });
    siteIndexEcrire_(y);
  });
  journaliser_(s, 'Site publié', titres.join(' · '));
  return { commit: commit.sha, publies: chemins, le: maintenant_() };
}

/** Avancement de la reconstruction du site après une publication. */
function siteSuivi_(p) {
  var r = siteGithub_('get', '/repos/' + SITE_DEPOT + '/actions/runs?per_page=5&branch=' + SITE_BRANCHE) || {};
  var run = (r.workflow_runs || []).filter(function (w) { return !p.commit || w.head_sha === p.commit; })[0];
  return run ? { etat: run.status, resultat: run.conclusion, le: run.updated_at } : { etat: 'attente' };
}

// ─── Drive de la paroisse : photos ───
function siteDrive_(p) {
  var q = 'trashed = false and (mimeType contains "image/")';
  if (p.texte) q += ' and title contains "' + String(p.texte).replace(/["\\]/g, ' ').slice(0, 60) + '"';
  var it = DriveApp.searchFiles(q), l = [];
  while (it.hasNext() && l.length < 300) { var f = it.next(); l.push({ id: f.getId(), nom: f.getName(), le: f.getLastUpdated().toISOString(), taille: f.getSize() }); }
  l.sort(function (a, b) { return a.le < b.le ? 1 : -1; });
  l = l.slice(0, Math.min(60, Number(p.nombre) || 36));
  l.forEach(function (x) {
    try { var t = DriveApp.getFileById(x.id).getThumbnail(); if (t) x.miniature = 'data:' + t.getContentType() + ';base64,' + Utilities.base64Encode(t.getBytes()); } catch (e) { /* sans miniature */ }
  });
  return l;
}
function siteDriveFichier_(p) {
  var f = DriveApp.getFileById(String(p.id || ''));
  if (f.getSize() > 15 * 1024 * 1024) throw erreur_('VALIDATION', 'Photo trop lourde (15 Mo au plus).');
  return { nom: f.getName(), type: f.getMimeType(), base64: Utilities.base64Encode(f.getBlob().getBytes()) };
}

/** Vérifie des liens externes : { url: code HTTP (0 = injoignable) }. */
function siteLiens_(p) {
  var urls = (p.urls || []).filter(function (u) { return /^https?:\/\//.test(u); }).slice(0, 60), r = {};
  if (!urls.length) return r;
  var reps = UrlFetchApp.fetchAll(urls.map(function (u) { return { url: u, method: 'get', muteHttpExceptions: true, followRedirects: true, validateHttpsCertificates: false }; }));
  urls.forEach(function (u, i) { try { r[u] = reps[i].getResponseCode(); } catch (e) { r[u] = 0; } });
  return r;
}

// ─── Réglages ───
function siteReglages_() { return { cle_ok: !!siteCle_(), cle_propre: !!PropertiesService.getScriptProperties().getProperty('SITE_GITHUB_CLE'), depot: SITE_DEPOT, url: SITE_URL }; }
function siteReglagesEcrire_(p, s) {
  var P = PropertiesService.getScriptProperties();
  if (p.cle) P.setProperty('SITE_GITHUB_CLE', String(p.cle).trim());
  if (p.cle_effacer) P.deleteProperty('SITE_GITHUB_CLE');
  journaliser_(s, 'Site : réglages', p.cle ? 'clé GitHub enregistrée' : p.cle_effacer ? 'clé GitHub retirée' : '');
  return siteReglages_();
}
function siteTester_() {
  try {
    var d = siteGithub_('get', '/repos/' + SITE_DEPOT);
    if (!d) return { message: '✗ Dépôt ' + SITE_DEPOT + ' introuvable avec cette clé.' };
    return { message: d.permissions && d.permissions.push ? '✓ Dépôt ' + SITE_DEPOT + ' : lecture et écriture.' : '✗ La clé peut lire le dépôt mais pas y écrire (droit « Contents » en écriture).' };
  } catch (e) { return { message: '✗ ' + e.message }; }
}
