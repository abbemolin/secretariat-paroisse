/**
 * Lien des fiancés (dossier de mariage) — page publique fiances/?f=<jeton>.
 *
 * Un seul lien pour le couple. Accès : le lien + la date de naissance de l'un des deux
 * (tant qu'aucune date de naissance n'est connue du dossier, le lien s'ouvre seul et commence par la demander).
 * Les fiancés y complètent ce qui les concerne (état civil, domiciles, situation, état religieux, informations
 * du baptême, coordonnées, témoins) : les modifications entrent directement dans le dossier, jusqu'à ce que
 * le prêtre verrouille les informations. Verrouillé : ils voient leurs informations et peuvent signaler une erreur.
 * Ils déposent leurs actes de naissance (copie intégrale), au besoin le certificat de mariage civil et le livret
 * de famille catholique de leurs parents (plusieurs pages) : chaque pièce arrive « à vérifier » dans le dossier.
 * Le prêtre responsable du dossier est prévenu dans l'appli (à défaut : ceux qui ont accès aux mariages).
 */
var FIANCES_SESSION_JOURS = 30;
var FIANCES_MAX = 10 * 1024 * 1024;
var FIANCES_TEMOINS_MAX = 12;
var FIANCES_RELANCE_JOURS = 14;   // lien pas ouvert ou incomplet : ligne « à relancer » dans « À traiter »
var FIANCES_PERSONNES = { fiance: 'fiancé', fiancee: 'fiancée' };
/** Champs que chaque fiancé peut modifier (préfixés fiance_ / fiancee_ dans le dossier). */
var FIANCES_CHAMPS = {
  prenoms: 'prénoms', nom: 'nom', pere: 'père', mere: 'mère', naissance_date: 'date de naissance', naissance_lieu: 'lieu de naissance', profession: 'profession',
  domicile: 'domicile', domicile_depuis: 'domicile (depuis)', domiciles_anterieurs: 'domiciles antérieurs', domicile_futur: 'domicile futur',
  celibataire: 'célibataire', conjoint_civil: 'conjoint civil', veuf_de: 'veuvage', veuf_mariage_date: 'veuvage', veuf_mariage_lieu: 'veuvage',
  veuf_deces_date: 'veuvage', veuf_deces_lieu: 'veuvage', divorce_de: 'divorce', divorce_mariage_date: 'divorce', divorce_mairie: 'divorce', divorce_date: 'divorce',
  religion: 'religion', bapteme_date: 'baptême', bapteme_eglise: 'baptême', bapteme_paroisse: 'baptême', bapteme_cp: 'baptême', bapteme_ville: 'baptême',
  parents_domicile: 'domicile des parents au baptême', confirme: 'confirmation', eucharistie: 'eucharistie', catechumenat_date: 'catéchuménat', mariage_anterieur: 'mariage antérieur',
  telephone: 'téléphone', email: 'e-mail'   // chacun le sien ; l'ancien contact du couple (FIANCES_COMMUNS) reste accepté
};
var FIANCES_DATES = ['naissance_date', 'veuf_mariage_date', 'veuf_deces_date', 'divorce_mariage_date', 'divorce_date', 'bapteme_date', 'catechumenat_date'];
var FIANCES_OUI_NON = ['celibataire', 'confirme', 'eucharistie', 'mariage_anterieur'];
var FIANCES_COMMUNS = { telephone: 'téléphone', email: 'e-mail', adresse: 'adresse' };
/** Pièces que les fiancés déposent. doc : clé du document du dossier (case « reçu ») ; plusieurs : plusieurs fichiers possibles. */
var FIANCES_PIECES = {
  naissance_fiance: { libelle: 'Acte de naissance – fiancé', doc: 'naissance_fiance' },
  naissance_fiancee: { libelle: 'Acte de naissance – fiancée', doc: 'naissance_fiancee' },
  civil: { libelle: 'Certificat de mariage civil', doc: 'civil' },
  livret_famille_fiance: { libelle: 'Livret de famille catholique – fiancé', plusieurs: true },
  livret_famille_fiancee: { libelle: 'Livret de famille catholique – fiancée', plusieurs: true }
};

function urlFiances_(jeton) { return baseFormulaires_() + 'fiances/?f=' + jeton; }

/** Ce que l'appli du secrétariat voit du lien des fiancés (dans le dossier). */
function fiancesVue_(don) {
  var f = don.fiances;
  if (!f || !f.jeton) return null;
  return { lien: urlFiances_(f.jeton), cree_le: f.cree_le || '', envoye_le: f.envoye_le || '', verrou: !!f.verrou, verrou_le: f.verrou_le || '', verrou_par: f.verrou_par || '',
    derniere_visite: f.derniere_visite || '', modifie_le: f.modifie_le || '', signalements: f.signalements || [],
    relance_le: f.relance_le || '', refus: f.refus || {}, manques: fiancesManques_(don), a_relancer: fiancesARelancer_(don, aujourdhui_()) };
}

function exigerMariage_(d) { if (d.type !== 'mariage') throw erreur_('INVALIDE', 'Le lien des fiancés n\'existe que pour un dossier de mariage.'); }

/** Secrétariat : crée (au besoin) le lien des fiancés du dossier ; p.envoye : note que le mail vient de partir. */
function lienFiancesRoute_(p, s) {
  return verrou_(function () {
    var d = trouverDossier_(p.id); exigerMariage_(d);
    var don = json2_(d.donnees, {}), neuf = !(don.fiances && don.fiances.jeton);
    don.fiances = don.fiances || {};
    if (neuf) { don.fiances.jeton = jeton_(); don.fiances.cree_le = maintenant_(); don.fiances.par = s.nom; }
    if (p.envoye) don.fiances.envoye_le = maintenant_();
    if (p.relance) don.fiances.relance_le = maintenant_();   // le mail de relance vient de partir
    d.donnees = JSON.stringify(don);
    if (neuf) ajouterHistorique_(d, s.nom, 'Lien des fiancés créé');
    if (neuf || p.envoye || p.relance) ecrireLigne_('Dossiers', d);
    return dossierComplet_(d);
  });
}

/** Secrétariat : verrouille ou rouvre les informations (p.verrou) ; marque un signalement comme traité (p.signalement = date). */
function verrouFiancesRoute_(p, s) {
  return verrou_(function () {
    var d = trouverDossier_(p.id); exigerMariage_(d);
    var don = json2_(d.donnees, {});
    if (!don.fiances || !don.fiances.jeton) throw erreur_('INVALIDE', 'Ce dossier n\'a pas encore de lien des fiancés.');
    if (p.signalement) {
      (don.fiances.signalements || []).forEach(function (x) { if (x.date === p.signalement) { x.traite_le = maintenant_(); x.traite_par = s.nom; } });
      d.donnees = JSON.stringify(don);
    } else {
      don.fiances.verrou = !!p.verrou; don.fiances.verrou_le = maintenant_(); don.fiances.verrou_par = s.nom;
      d.donnees = JSON.stringify(don);
      ajouterHistorique_(d, s.nom, p.verrou ? 'Lien des fiancés : informations verrouillées' : 'Lien des fiancés : informations rouvertes');
    }
    ecrireLigne_('Dossiers', d);
    return dossierComplet_(d);
  });
}

/**
 * Ce qu'il reste aux fiancés à donner par leur lien : état religieux et informations du baptême, témoins, actes de naissance.
 * Renvoie [{ de: 'fiance' | 'fiancee', quoi }] (vide : tout y est). Un catéchumène n'a pas de baptême à renseigner.
 */
function fiancesManques_(don) {
  var i = don.infos || {}, docs = don.documents || {}, pieces = don.pieces || [], m = [];
  var temoins = temoinsFiances_(i.temoins_liste);
  Object.keys(FIANCES_PERSONNES).forEach(function (p) {
    var g = function (c) { return String(i[p + '_' + c] == null ? '' : i[p + '_' + c]).trim(); };
    var manque = function (quoi) { m.push({ de: p, quoi: quoi }); };
    if (!g('religion')) manque('religion');
    if (!g('catechumenat_date')) {
      if (!g('bapteme_date')) manque('date du baptême');
      if (!(g('bapteme_eglise') || g('bapteme_paroisse')) || !g('bapteme_ville')) manque('église et ville du baptême');
      if (!g('confirme')) manque('confirmation (oui ou non)');
      if (!g('eucharistie')) manque('première communion (oui ou non)');
    }
    if (!g('celibataire')) manque('célibataire (oui ou non)');
    if (!temoins.some(function (t) { return t.de === p; })) manque('au moins un témoin');
    var cle = 'naissance_' + p;
    if (!(docs[cle] || {}).recu && !pieces.some(function (x) { return x.fiances === cle && !x.refusee; })) manque('acte de naissance');
  });
  return m;
}
/** Lien envoyé depuis FIANCES_RELANCE_JOURS jours (ou relancé depuis autant), informations non verrouillées, et jamais ouvert ou encore incomplet. */
function fiancesARelancer_(don, auj) {
  var f = don.fiances;
  if (!f || !f.jeton || !f.envoye_le || f.verrou) return false;
  var depuis = dateDecalee_(String(f.relance_le || f.envoye_le).slice(0, 10), 0, FIANCES_RELANCE_JOURS);
  if (!depuis || auj < depuis) return false;
  return !f.derniere_visite || fiancesManques_(don).length > 0;
}
function liensFiancesARelancer_(dossiers) {
  var auj = aujourdhui_();
  return (dossiers || []).filter(function (d) { return d.type === 'mariage' && d.etat === 'ouvert' && fiancesARelancer_(json2_(d.donnees, {}), auj); });
}

/**
 * Secrétariat : décision sur une pièce déposée par les fiancés. p = { id, piece (id du fichier), decision: 'recu' | 'refaire', motif }.
 * « Reçu » coche le document ; « À refaire » garde la pièce dans le dossier, note le motif (montré aux fiancés dans leur lien) et retire « à vérifier ».
 */
function pieceFiancesRoute_(p, s) {
  return verrou_(function () {
    var d = trouverDossier_(p.id); exigerMariage_(d);
    var don = json2_(d.donnees, {}), piece = (don.pieces || []).filter(function (x) { return x.id === p.piece && x.fiances; })[0];
    if (!piece) throw erreur_('INTROUVABLE', 'Pièce introuvable.');
    var conf = FIANCES_PIECES[piece.fiances] || {};
    don.documents = don.documents || {}; don.fiances = don.fiances || {}; don.fiances.refus = don.fiances.refus || {};
    if (p.decision === 'recu') {
      piece.a_verifier = false; piece.verifiee = { le: maintenant_(), par: s.nom }; delete piece.refusee;
      if (conf.doc) don.documents[conf.doc] = { recu: true, date: maintenant_() };
      delete don.fiances.refus[piece.fiances];
      d.donnees = JSON.stringify(don);
      ajouterHistorique_(d, s.nom, 'Pièce vérifiée : ' + (conf.libelle || piece.libelle));
    } else if (p.decision === 'refaire') {
      var motif = String(p.motif || '').replace(/\r/g, '').trim().slice(0, 300);
      if (!motif) throw erreur_('INVALIDE', 'Indiquez ce qui ne va pas.');
      piece.a_verifier = false; delete piece.verifiee; piece.refusee = { motif: motif, le: maintenant_(), par: s.nom };
      var restantes = don.pieces.filter(function (x) { return x.fiances === piece.fiances && !x.refusee; });
      // Les fiancés voient le motif dans leur lien, sauf s'ils ont déjà déposé une autre version de cette pièce (pièce unique)
      if (conf.plusieurs || !restantes.length) don.fiances.refus[piece.fiances] = { motif: motif, date: maintenant_() };
      if (conf.doc) {
        if (!restantes.length) delete don.documents[conf.doc];   // plus rien de valable : ni « reçu » ni « à vérifier »
        else if (!(don.documents[conf.doc] || {}).recu && !restantes.some(function (x) { return x.a_verifier; })) delete don.documents[conf.doc];
      }
      d.donnees = JSON.stringify(don);
      ajouterHistorique_(d, s.nom, 'Pièce à refaire : ' + (conf.libelle || piece.libelle) + ' – ' + motif);
    } else throw erreur_('INVALIDE', 'Décision inconnue.');
    d.maj_le = maintenant_(); d.maj_par = s.nom;
    ecrireLigne_('Dossiers', d);
    return dossierComplet_(d);
  });
}

// ─────────────────────────────── Page publique ───────────────────────────────

function dossierParFiances_(j) {
  if (!/^[a-f0-9]{32}$/.test(String(j || ''))) throw erreur_('LIEN', 'Ce lien n\'est pas valable.');
  var d = lignes_('Dossiers').filter(function (x) { return x.type === 'mariage' && String(x.donnees || '').indexOf(j) > -1 && (json2_(x.donnees, {}).fiances || {}).jeton === j; })[0];
  if (!d || d.etat !== 'ouvert') throw erreur_('LIEN', 'Ce lien n\'est plus valable. Contactez la paroisse : ' + CONFIG.ALIAS + '.');
  return d;
}
function signatureFiances_(id, exp, jeton) {
  return hex_(Utilities.computeHmacSha256Signature('fia|' + id + '|' + exp + '|' + String(jeton).slice(0, 16), secretChef_())).slice(0, 40);
}
function sessionFiancesValide_(d, jeton, session) {
  var x = String(session || '').split('.');
  return x.length === 2 && Number(x[0]) > Date.now() && x[1] === signatureFiances_(d.id, x[0], jeton);
}
function nouvelleSessionFiances_(d, jeton) {
  var exp = Date.now() + FIANCES_SESSION_JOURS * 86400000;
  return exp + '.' + signatureFiances_(d.id, exp, jeton);
}
function datesNaissanceFiances_(infos) {
  return ['fiance_naissance_date', 'fiancee_naissance_date'].map(function (k) { return String(infos[k] || '').slice(0, 10); }).filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); });
}
function prenomsFiances_(infos) {
  var un = function (t) { return String(t || '').trim().split(/[\s,]+/)[0] || ''; };
  return [un(infos.fiance_prenoms), un(infos.fiancee_prenoms)].filter(String).join(' et ');
}

/** Ce que la page des fiancés reçoit : seulement les champs qu'ils peuvent voir. */
function fiancesVuePublique_(d, session) {
  var don = json2_(d.donnees, {}), i = don.infos || {}, f = don.fiances || {}, docs = don.documents || {}, pieces = don.pieces || [];
  var infos = {};
  Object.keys(FIANCES_PERSONNES).forEach(function (p) { Object.keys(FIANCES_CHAMPS).forEach(function (k) { infos[p + '_' + k] = i[p + '_' + k] == null ? '' : String(i[p + '_' + k]); }); });
  Object.keys(FIANCES_COMMUNS).forEach(function (k) { infos[k] = i[k] == null ? '' : String(i[k]); });
  var etatPieces = {};
  Object.keys(FIANCES_PIECES).forEach(function (cle) {
    var conf = FIANCES_PIECES[cle], doc = conf.doc ? docs[conf.doc] || {} : {};
    var bonnes = pieces.filter(function (x) { return x.fiances === cle && !x.refusee; }), refus = (f.refus || {})[cle];
    etatPieces[cle] = { libelle: conf.libelle, plusieurs: !!conf.plusieurs, nombre: bonnes.length, refus: refus && !doc.recu ? refus.motif : '',
      etat: doc.recu ? 'recu' : (doc.a_verifier || bonnes.length) ? 'depose' : '' };
  });
  var resp = d.responsable ? lignes_('Utilisateurs').filter(function (u) { return u.id === d.responsable; })[0] : null;
  return { acces: true, session: session, paroisse: reglages_().paroisse, couple: prenomsFiances_(i), verrou: !!f.verrou, pretre: resp ? resp.nom : '',
    infos: infos, temoins: temoinsFiances_(i.temoins_liste), pieces: etatPieces, manques: fiancesManques_(don),
    signalements: (f.signalements || []).map(function (x) { return { date: x.date, texte: x.texte, traite: !!x.traite_le }; }) };
}
function temoinsFiances_(liste) {
  return (Array.isArray(liste) ? liste : []).map(function (t) {
    return { de: t.de === 'fiancee' ? 'fiancee' : 'fiance', prenoms: String(t.prenoms || '').replace(/\s+/g, ' ').trim().slice(0, 120), nom: String(t.nom || '').replace(/\s+/g, ' ').trim().slice(0, 120) };
  }).filter(function (t) { return t.prenoms || t.nom; }).slice(0, FIANCES_TEMOINS_MAX * 2);
}
function valeurFiances_(cle, v) {
  v = String(v == null ? '' : v).replace(/\r/g, '').trim();
  if (FIANCES_DATES.indexOf(cle) > -1) return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  if (FIANCES_OUI_NON.indexOf(cle) > -1) return v === 'oui' || v === 'non' ? v : '';
  return v.slice(0, cle === 'domiciles_anterieurs' ? 400 : 200);
}
/** Prévenir le prêtre responsable (à défaut : ceux qui ont accès aux mariages) ; une alerte par heure et par sujet. */
function prevenirFiances_(d, titre, cle) {
  var cache = CacheService.getScriptCache(), k = 'fia_notif_' + cle + '_' + d.id;
  if (cache.get(k)) return;
  cache.put(k, '1', 3600);
  var lien = '#/dossiers/' + d.id, cibles = [];
  if (d.responsable && lignes_('Utilisateurs').some(function (u) { return u.id === d.responsable && estActif_(u); })) cibles = [d.responsable];
  else cibles = lignes_('Utilisateurs').filter(estActif_).filter(function (u) { return u.role === 'admin' || peutLire_({ role: u.role, acces: accesDe_(u) }, 'dossiers', 'mariage'); }).map(function (u) { return u.id; });
  cibles.forEach(function (uid) { notifier_(uid, titre, d.nom, lien); });
}

/** Actions de la page publique : public.fiances, public.fiancesEcrire, public.fiancesPiece, public.fiancesSignaler. */
function actionFiancesPublic_(action, p) {
  p = p || {};
  var jeton = String(p.f || '');
  compteurChef_('fia_' + jeton.slice(0, 32), 120, 3600, 'Trop de demandes en peu de temps. Réessayez dans une heure.');
  var d = dossierParFiances_(jeton), don = json2_(d.donnees, {}), infos = don.infos || {};
  // Accès : session encore valable, ou date de naissance de l'un des deux
  var dates = datesNaissanceFiances_(infos), session = '';
  if (dates.length) {
    if (sessionFiancesValide_(d, jeton, p.session)) session = String(p.session);
    else if (p.naissance) {
      if (dates.indexOf(String(p.naissance).slice(0, 10)) === -1) {
        compteurChef_('fia_essai_' + jeton.slice(0, 32), 8, 3600, 'Trop d\'essais. Réessayez dans une heure, ou contactez la paroisse.');
        throw erreur_('ACCES', 'Cette date de naissance ne correspond pas. Indiquez la date de naissance du fiancé ou de la fiancée.');
      }
      session = nouvelleSessionFiances_(d, jeton);
    } else {
      if (action === 'public.fiances') return { acces: false, paroisse: reglages_().paroisse, couple: prenomsFiances_(infos) };
      throw erreur_('ACCES', 'Votre session a expiré : rouvrez le lien et indiquez votre date de naissance.');
    }
  } else session = nouvelleSessionFiances_(d, jeton);

  if (action === 'public.fiances') {
    verrou_(function () { var x = trouverDossier_(d.id), dn = json2_(x.donnees, {}); if (dn.fiances) { dn.fiances.derniere_visite = maintenant_(); x.donnees = JSON.stringify(dn); ecrireLigne_('Dossiers', x); } });
    return fiancesVuePublique_(trouverDossier_(d.id), session);
  }

  if (action === 'public.fiancesEcrire') {
    var changes = [];
    var res = verrou_(function () {
      var x = trouverDossier_(d.id), dn = json2_(x.donnees, {}), i = dn.infos || {};
      if ((dn.fiances || {}).verrou) throw erreur_('VERROU', 'Vos informations ont été validées avec le prêtre : elles ne se modifient plus ici. Vous pouvez lui signaler une erreur.');
      var recu = p.infos || {};
      var ecrire = function (cle, type, quoi) {
        if (recu[cle] === undefined) return;
        var v = valeurFiances_(type, recu[cle]);
        if (type === 'email' && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) throw erreur_('INVALIDE', 'Adresse e-mail invalide.');
        if (String(i[cle] == null ? '' : i[cle]) === v) return;
        i[cle] = v;
        if (changes.indexOf(quoi) === -1) changes.push(quoi);
      };
      Object.keys(FIANCES_PERSONNES).forEach(function (pers) {
        Object.keys(FIANCES_CHAMPS).forEach(function (k) { ecrire(pers + '_' + k, k, FIANCES_PERSONNES[pers] + ' : ' + FIANCES_CHAMPS[k]); });
      });
      Object.keys(FIANCES_COMMUNS).forEach(function (k) { ecrire(k, k, FIANCES_COMMUNS[k]); });
      if (p.temoins !== undefined) {
        var t = temoinsFiances_(p.temoins);
        ['fiance', 'fiancee'].forEach(function (de) { if (t.filter(function (y) { return y.de === de; }).length > FIANCES_TEMOINS_MAX) throw erreur_('INVALIDE', 'Trop de témoins.'); });
        if (JSON.stringify(t) !== JSON.stringify(temoinsFiances_(i.temoins_liste))) { i.temoins_liste = t; changes.push('témoins'); }
      }
      if (!changes.length) return x;
      dn.infos = i;
      dn.fiances.modifie_le = maintenant_();
      x.donnees = JSON.stringify(dn);
      x.nom = nomDossier_('mariage', i) || x.nom;
      var contact = contactDossier_('mariage', i);   // mail et téléphone de chacun
      x.email = contact.email || x.email; x.telephone = contact.telephone || x.telephone;
      ajouterHistorique_(x, 'Lien des fiancés', 'Informations modifiées par les fiancés : ' + changes.join(', '));
      x.maj_le = maintenant_(); x.maj_par = 'Lien des fiancés';
      return ecrireLigne_('Dossiers', x);
    });
    if (changes.length) { prevenirFiances_(res, 'Fiancés : informations modifiées', 'infos'); journaliser_(null, 'Lien des fiancés : informations modifiées', res.nom); }
    // la date de naissance vient d'être donnée : la session reste valable
    return fiancesVuePublique_(trouverDossier_(d.id), session);
  }

  if (action === 'public.fiancesPiece') {
    var conf = FIANCES_PIECES[String(p.cle || '')];
    if (!conf) throw erreur_('INVALIDE', 'Cette pièce n\'est pas demandée.');
    var fi = p.fichier || {};
    if (!fi.base64) throw erreur_('INVALIDE', 'Aucun fichier.');
    var octets = Utilities.base64Decode(String(fi.base64));
    if (octets.length > FIANCES_MAX) throw erreur_('INVALIDE', 'Le fichier est trop lourd (10 Mo maximum).');
    var nomF = String(fi.nom || 'piece').slice(0, 120), ext = ((nomF.match(/\.([a-z0-9]{2,5})$/i) || [])[1] || '').toLowerCase(), typeF = String(fi.type || '').toLowerCase();
    if (!/^(application\/pdf|image\/)/.test(typeF) && ['pdf', 'jpg', 'jpeg', 'png', 'heic', 'heif', 'webp'].indexOf(ext) === -1) throw erreur_('INVALIDE', 'Merci de déposer un PDF ou une photo.');
    var toutes = (don.pieces || []).filter(function (x) { return x.fiances === p.cle; }), deja = toutes.length;
    if (toutes.filter(function (x) { return !x.refusee; }).length >= (conf.plusieurs ? 8 : 4) || deja >= 20) throw erreur_('INVALIDE', 'Cette pièce a déjà été déposée plusieurs fois. Contactez la paroisse si besoin.');
    var fichier = dossierDriveDe_(d).createFile(Utilities.newBlob(octets, typeF || 'application/octet-stream',
      nomFichierDossier_(d, conf.libelle + (deja ? ' ' + (deja + 1) : ''), ext || (typeF === 'application/pdf' ? 'pdf' : 'jpg'))));
    var d2 = verrou_(function () {
      var x = trouverDossier_(d.id), dn = json2_(x.donnees, {});
      dn.pieces = (dn.pieces || []).concat([{ id: fichier.getId(), nom: fichier.getName(), libelle: conf.libelle + ' (déposé par les fiancés)', doc: '', fiances: p.cle,
        a_verifier: true, date: maintenant_(), par: 'Lien des fiancés', genere: false }]);
      if (dn.fiances && dn.fiances.refus) delete dn.fiances.refus[p.cle];   // la pièce refaite remplace celle qui était « à refaire »
      if (conf.doc) {   // la case « reçu » reste au prêtre : la pièce arrive « à vérifier »
        dn.documents = dn.documents || {};
        if (!(dn.documents[conf.doc] && dn.documents[conf.doc].recu)) dn.documents[conf.doc] = { a_verifier: true, date: maintenant_() };
      }
      x.donnees = JSON.stringify(dn);
      ajouterHistorique_(x, 'Lien des fiancés', 'Pièce déposée, à vérifier : ' + conf.libelle);
      x.maj_le = maintenant_(); x.maj_par = 'Lien des fiancés';
      return ecrireLigne_('Dossiers', x);
    });
    prevenirFiances_(d2, 'Fiancés : pièce à vérifier – ' + conf.libelle, 'piece_' + p.cle);
    journaliser_(null, 'Lien des fiancés : pièce déposée', d2.nom + ' : ' + conf.libelle);
    return fiancesVuePublique_(trouverDossier_(d.id), session);
  }

  if (action === 'public.fiancesSignaler') {
    var texte = String(p.texte || '').replace(/\r/g, '').trim().slice(0, 1500);
    if (texte.length < 5) throw erreur_('INVALIDE', 'Merci d\'écrire votre message.');
    var d3 = verrou_(function () {
      var x = trouverDossier_(d.id), dn = json2_(x.donnees, {});
      dn.fiances.signalements = (dn.fiances.signalements || []).concat([{ date: maintenant_(), texte: texte }]).slice(-20);
      x.donnees = JSON.stringify(dn);
      ajouterHistorique_(x, 'Lien des fiancés', 'Erreur signalée par les fiancés : ' + texte.slice(0, 200));
      x.maj_le = maintenant_(); x.maj_par = 'Lien des fiancés';
      return ecrireLigne_('Dossiers', x);
    });
    prevenirFiances_(d3, 'Fiancés : erreur signalée', 'signal_' + Date.now());
    return fiancesVuePublique_(trouverDossier_(d.id), session);
  }
  throw erreur_('ACTION_INCONNUE', 'Action inconnue : ' + action);
}
var EMPREINTE_Fiances = 'ca5051f78a';   // version de ce fichier, écrite par outils/maj-verification.js : ne pas modifier
