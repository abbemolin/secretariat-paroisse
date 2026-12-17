/**
 * Les 40 Heures : inscriptions à l'adoration du Saint Sacrement, à l'église Saint-Louis.
 *  - Du dimanche de la Quinquagésime à 20 h au mardi avant les Cendres à 18 h (dates calculées chaque année) : 46 heures, jour et nuit.
 *  - Deux adorateurs par heure ; une inscription = une personne, qui peut prendre plusieurs heures. Une heure assurée reste possible.
 *  - Heures de messe ou d'office : fermées d'après l'agenda public, ajustables à la main dans l'appli.
 *  - Page publique : croix-glorieuse.org/40-heures/ (lien stable : secretariat.croix-glorieuse.org/40-heures/). Elle ne montre que le nombre d'adorateurs.
 *      ?m=…  lien personnel du mail de confirmation : voir ses heures, en ajouter, se désinscrire jusqu'à la veille.
 *  - Mails : confirmation, un rappel le samedi (la suite le dimanche si le quota Gmail est atteint), un remerciement le mercredi des Cendres.
 *  - Appli : curé, vicaire, secrétaire. Résumé chaque matin au curé tant que les inscriptions sont ouvertes.
 *  RGPD : nom, e-mail ou téléphone ; effacés un mois après.
 */

var COLONNES_QH = ['id', 'jeton', 'annee', 'nom', 'email', 'telephone', 'heures', 'cree_le', 'maj_le', 'source', 'rappel_le', 'merci_le'];
var QH_ROLES = ['admin', 'cure', 'vicaire', 'secretaire'];
var QH_PAR_HEURE = 2;
var QH_QUOTA_GARDE = 10;   // envois Gmail laissés au courrier de la paroisse
var QH_LIEU = 'Église Saint-Louis, 11 rue Saint-Louis, Strasbourg';
var QH_PORTE = 'La nuit, la porte de l\'église paraît fermée : il suffit de la pousser pour entrer.';
var B_QH = 'Voir ou changer mes heures';

// ─── Édition de l'année ───

function paquesQh_(a) {
  var g = a % 19, c = Math.floor(a / 100), h = (c - Math.floor(c / 4) - Math.floor((8 * c + 13) / 25) + 19 * g + 15) % 30;
  var i = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - g) / 11));
  var j = (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7, l = i - j, m = 3 + Math.floor((l + 40) / 44);
  return new Date(a, m - 1, l + 28 - 31 * Math.floor(m / 4), 12);
}
/** { annee, debut, fin, samedi, dimanche, cendres } ; jusqu'à un mois après la fin, c'est encore l'édition passée. */
function editionQh_() {
  var de = function (a) {
    var p = paquesQh_(a), j = function (n) { return Utilities.formatDate(new Date(p.getFullYear(), p.getMonth(), p.getDate() + n, 12), RDV_ZONE, 'yyyy-MM-dd'); };
    return { annee: String(a), debut: instantRdv_(j(-49), 20 * 60), fin: instantRdv_(j(-47), 18 * 60), samedi: j(-50), dimanche: j(-49), cendres: j(-46), lendemain: j(-45) };
  };
  var a = Number(aujourdhui_().slice(0, 4)), e = de(a);
  return Date.now() > e.fin.getTime() + 31 * 86400000 ? de(a + 1) : e;
}
function qhReglages_() {
  var e = editionQh_(), r = json2_(props_().getProperty('QH_REGLAGES'), {});
  return r.annee === e.annee ? r : { annee: e.annee, ouvert: false, heures: {} };   // nouvelle année : inscriptions fermées, réglages neufs
}
function garderQhReglages_(r) { props_().setProperty('QH_REGLAGES', JSON.stringify(r)); }
function feuilleQh_() { return feuilleEsp_('QuaranteHeures', COLONNES_QH); }
function adorateursQh_() {
  var a = editionQh_().annee;
  return lignes_('QuaranteHeures').filter(function (x) { return String(x.annee) === a; });
}
function heuresDe_(x) { return json2_(x.heures, []); }

/** Messes et offices de l'agenda public pendant les 40 Heures : { debut ISO de l'heure : nom affiché }. Gardé 10 minutes. */
function officesQh_(e) {
  var cache = CacheService.getScriptCache(), cle = 'qh_offices_' + e.annee, c = cache.get(cle);
  if (c) return JSON.parse(c);
  var r = {};
  try {
    calendrier_().getEvents(e.debut, e.fin).forEach(function (ev) {
      var t = ev.getTitle();
      if (ev.isAllDayEvent() || /^\s*pas d[e']/i.test(t) || /servants?|r[ée]p[ée]tition|r[ée]union|service de messe/i.test(t)) return;
      var nom = /messe/i.test(t) ? 'Messe' : /laudes/i.test(t) ? 'Laudes' : /v[êe]pres/i.test(t) ? 'Vêpres' : /complies/i.test(t) ? 'Complies'
        : /office|obs[èe]ques|fun[ée]railles|enterrement|mariage|bapt[êe]me/i.test(t) ? 'Célébration' : '';   // jamais de nom propre sur la page publique
      if (!nom) return;
      for (var h = e.debut.getTime(); h < e.fin.getTime(); h += 3600000) {
        if (ev.getStartTime().getTime() < h + 3600000 && ev.getEndTime().getTime() > h) { var k = new Date(h).toISOString(); r[k] = r[k] && r[k] !== nom ? 'Offices' : nom; }
      }
    });
    cache.put(cle, JSON.stringify(r), 600);
  } catch (err) { console.error('agenda 40 Heures', err); }
  return r;
}
/** Les 46 heures : { debut, n, ferme (motif ou ''), auto (fermée par l'agenda), passee }. */
function heuresQh_() {
  var e = editionQh_(), regles = qhReglages_().heures || {}, offices = officesQh_(e), compte = {}, l = [];
  adorateursQh_().forEach(function (x) { heuresDe_(x).forEach(function (h) { compte[h] = (compte[h] || 0) + 1; }); });
  for (var t = e.debut.getTime(); t < e.fin.getTime(); t += 3600000) {
    var k = new Date(t).toISOString(), main = regles[k];
    l.push({ debut: k, n: compte[k] || 0, ferme: main === 'ouverte' ? '' : main || offices[k] || '', auto: offices[k] || '', passee: t <= Date.now() });
  }
  return l;
}
function bilanQh_(heures) {
  var o = heures.filter(function (h) { return !h.ferme; });
  return { heures: o.length, vides: o.filter(function (h) { return !h.n; }).length, seules: o.filter(function (h) { return h.n === 1; }).length,
    assurees: o.filter(function (h) { return h.n >= QH_PAR_HEURE; }).length, personnes: adorateursQh_().filter(function (x) { return heuresDe_(x).length; }).length };
}

// ─── Textes ───

function urlQh_(m) { return baseFormulaires_() + '40-heures/' + (m ? '?m=' + m : ''); }
function heureLongueQh_(iso) {   // « dimanche 7 février 2027, de 23 h à minuit »
  var a = Number(heureRdv_(iso).slice(0, 2)), b = (a + 1) % 24, nom = function (h) { return h === 0 ? 'minuit' : h + ' h'; };
  return quandRdv_(iso).split(' à ')[0] + ', de ' + nom(a) + ' à ' + nom(b);
}
function listeHeuresQh_(l) { return l.slice().sort().map(function (h) { return '- ' + heureLongueQh_(h); }).join('\n'); }
function deNuitQh_(l) { return l.some(function (h) { var n = Number(heureRdv_(h).slice(0, 2)); return n >= 20 || n < 7; }); }
function mailQh_(x, sujet, texte, boutons) { return mailRdv_(x, sujet, texte, boutons || []); }
function boutonQh_(x) { return [{ texte: B_QH, url: urlQh_(x.jeton) }]; }
function confirmerQh_(x) {
  var l = heuresDe_(x);
  return mailQh_(x, 'Votre inscription aux 40 Heures', 'Bonjour ' + x.nom + ',\n\nMerci ! Votre inscription à l\'adoration du Saint Sacrement, pendant les 40 Heures, est bien enregistrée :\n\n' + listeHeuresQh_(l) + '\n\n' + QH_LIEU +
    (deNuitQh_(l) ? '\n' + QH_PORTE : '') + '\n\nSi vous avez un empêchement, vous pouvez changer d\'heure ou vous désinscrire jusqu\'à la veille :\n[Bouton : ' + B_QH + ']\n\n' + FORMULE_FIN, boutonQh_(x));
}

// ─── Page publique ───

function etatPublicQh_(x) {
  var e = editionQh_(), auj = aujourdhui_();
  return { annee: e.annee, debut: e.debut.toISOString(), fin: e.fin.toISOString(), ouvert: !!qhReglages_().ouvert, termine: Date.now() >= e.fin.getTime(), par_heure: QH_PAR_HEURE, lieu: QH_LIEU, porte: QH_PORTE,
    heures: heuresQh_().map(function (h) { return { debut: h.debut, n: h.n, ferme: h.ferme }; }),
    moi: x ? { nom: x.nom, email: !!x.email, heures: heuresDe_(x).slice().sort().map(function (h) { return { debut: h, modifiable: jourRdv_(h) > auj }; }) } : null };
}
function qhParJeton_(m) {
  var x = /^[a-f0-9]{32}$/.test(String(m || '')) ? adorateursQh_().filter(function (y) { return y.jeton === m; })[0] : null;
  if (!x) throw erreur_('LIEN', 'Ce lien n\'est plus valable.');
  return x;
}
/** Garde les heures demandées qui existent, sont ouvertes et n'ont pas commencé ; refuse tout si l'une d'elles ne va pas. */
function heuresValidesQh_(demandees) {
  var dispo = {}, vues = {};
  heuresQh_().forEach(function (h) { dispo[h.debut] = h; });
  return (Array.isArray(demandees) ? demandees : []).slice(0, 60).map(String).filter(function (h) { return vues[h] ? false : (vues[h] = true); }).map(function (h) {
    var d = dispo[h];
    if (!d) throw erreur_('INVALIDE', 'Cette heure n\'existe pas.');
    if (d.ferme) throw erreur_('FERME', 'L\'heure ' + heureLongueQh_(h) + ' n\'est pas proposée (' + d.ferme.toLowerCase() + ').');
    if (d.passee) throw erreur_('FERME', 'L\'heure ' + heureLongueQh_(h) + ' a déjà commencé.');
    return h;
  });
}
/** Inscrit une personne (même nom et même e-mail ou téléphone : ses heures s'ajoutent). À appeler sous verrou. */
function inscrireQh_(p, source) {
  var court = function (v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); };
  var nom = court(p.nom, 100), email = normMail_(p.email), tel = court(p.telephone, 30), chiffres = function (t) { return String(t).replace(/\D/g, '').slice(-9); };
  if (nom.length < 2) throw erreur_('INVALIDE', 'Indiquez votre prénom et votre nom.');
  if (court(p.email, 120) && !email) throw erreur_('INVALIDE', 'Cette adresse e-mail n\'est pas valable.');
  if (!email && chiffres(tel).length < 9) throw erreur_('INVALIDE', 'Indiquez une adresse e-mail ou un numéro de téléphone.');
  var heures = heuresValidesQh_(p.heures);
  if (!heures.length) throw erreur_('INVALIDE', 'Choisissez au moins une heure.');
  var cle = function (t) { return sansAccents_(String(t)).toLowerCase().replace(/[^a-z]/g, ''); };
  var x = adorateursQh_().filter(function (y) { return cle(y.nom) === cle(nom) && (email ? y.email === email : !y.email && chiffres(y.telephone) === chiffres(tel)); })[0];
  if (!x) x = { id: uid_(), jeton: jeton_(), annee: editionQh_().annee, nom: nom, email: email, telephone: tel, heures: '[]', cree_le: maintenant_(), source: source };
  var l = heuresDe_(x);
  heures.forEach(function (h) { if (l.indexOf(h) < 0) l.push(h); });
  x.heures = JSON.stringify(l.sort()); x.maj_le = maintenant_();
  if (!x.telephone && tel) x.telephone = tel;
  ecrireLigne_('QuaranteHeures', x);
  return { x: x, heures: heures };
}
function actionQhPublique_(action, p) {
  compteurChef_('qh_' + String(p.m || 'tous').slice(0, 32), p.m ? 120 : 2000, 3600, 'Trop de demandes en peu de temps. Réessayez dans une heure.');
  feuilleQh_();
  if (action === 'qh.public') return etatPublicQh_(p.m ? qhParJeton_(p.m) : null);
  if (!qhReglages_().ouvert) throw erreur_('FERME', 'Les inscriptions ne sont pas ouvertes pour le moment.');
  if (action === 'qh.inscrire') {
    if (p.site_web) return etatPublicQh_(null);   // pot de miel anti-robots
    compteurChef_('qh_inscrire', 150, 3600, 'Beaucoup d\'inscriptions en ce moment. Réessayez dans quelques minutes.');
    var r = verrou_(function () { return inscrireQh_(p, 'Site'); });
    var e = etatPublicQh_(null);
    e.inscrit = { heures: r.heures, mail: r.x.email ? confirmerQh_(r.x) : null };   // le lien personnel ne part que par mail
    return e;
  }
  if (action === 'qh.ajouter') {
    var a = verrou_(function () {
      var x = qhParJeton_(p.m), l = heuresDe_(x);
      heuresValidesQh_(p.heures).forEach(function (h) { if (l.indexOf(h) < 0) l.push(h); });
      x.heures = JSON.stringify(l.sort()); x.maj_le = maintenant_();
      return ecrireLigne_('QuaranteHeures', x);
    });
    var ea = etatPublicQh_(a); ea.inscrit = { heures: p.heures, mail: a.email ? confirmerQh_(a) : null };
    return ea;
  }
  if (action === 'qh.retirer') {
    var z = verrou_(function () {
      var x = qhParJeton_(p.m), h = String(p.heure || '');
      if (heuresDe_(x).indexOf(h) < 0) return x;
      if (jourRdv_(h) <= aujourdhui_()) throw erreur_('FERME', 'On se désinscrit au plus tard la veille. Merci d\'appeler le secrétariat de la paroisse.');
      x.heures = JSON.stringify(heuresDe_(x).filter(function (y) { return y !== h; })); x.maj_le = maintenant_();
      return ecrireLigne_('QuaranteHeures', x);
    });
    return etatPublicQh_(z);
  }
  throw erreur_('ACTION', 'Action inconnue.');
}

// ─── Page « 40 Heures » de l'appli ───

function listerQhRoute_(p, s) {
  feuilleQh_();
  var e = editionQh_();
  CacheService.getScriptCache().remove('qh_offices_' + e.annee);   // l'appli relit toujours l'agenda
  var heures = heuresQh_(), gens = adorateursQh_();
  return { annee: e.annee, debut: e.debut.toISOString(), fin: e.fin.toISOString(), samedi: e.samedi, cendres: e.cendres, ouvert: !!qhReglages_().ouvert, lien: urlQh_(), lieu: QH_LIEU, porte: QH_PORTE, par_heure: QH_PAR_HEURE,
    bilan: bilanQh_(heures), heures: heures, quota: MailApp.getRemainingDailyQuota(),
    adorateurs: gens.filter(function (x) { return heuresDe_(x).length; }).map(function (x) { return { id: x.id, nom: x.nom, email: x.email, telephone: x.telephone, heures: heuresDe_(x), cree_le: x.cree_le, source: x.source }; })
      .sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr'); }) };
}
function ouvrirQhRoute_(p, s) {
  verrou_(function () { var r = qhReglages_(); r.ouvert = !!p.ouvert; garderQhReglages_(r); });
  if (p.ouvert) assurerQh_();
  journaliser_(s, p.ouvert ? '40 Heures : inscriptions ouvertes' : '40 Heures : inscriptions fermées', '');
  return listerQhRoute_(p, s);
}
/** Ferme ou rouvre une heure. etat : 'ouverte', un motif (« Messe »…), ou '' pour suivre l'agenda public. */
function heureQhRoute_(p, s) {
  verrou_(function () {
    var h = String(p.heure || ''), r = qhReglages_(), etat = String(p.etat || '').trim().slice(0, 40);
    if (!heuresQh_().some(function (x) { return x.debut === h; })) throw erreur_('INVALIDE', 'Cette heure n\'existe pas.');
    r.heures = r.heures || {};
    if (etat) r.heures[h] = etat; else delete r.heures[h];
    garderQhReglages_(r);
  });
  journaliser_(s, '40 Heures : heure modifiée', heureLongueQh_(p.heure) + ' – ' + (p.etat || 'selon l\'agenda'));
  return listerQhRoute_(p, s);
}
function ajouterQhRoute_(p, s) {
  feuilleQh_();
  var r = verrou_(function () { return inscrireQh_(p, s.nom); }), mail = r.x.email ? confirmerQh_(r.x) : null;
  journaliser_(s, '40 Heures : inscription ajoutée', r.x.nom);
  var l = listerQhRoute_(p, s); l.mail = mail;
  return l;
}
function retirerQhRoute_(p, s) {
  var nom = verrou_(function () {
    var x = adorateursQh_().filter(function (y) { return y.id === p.id; })[0];
    if (!x) throw erreur_('INTROUVABLE', 'Inscription introuvable.');
    x.heures = JSON.stringify(heuresDe_(x).filter(function (h) { return h !== p.heure; })); x.maj_le = maintenant_();
    ecrireLigne_('QuaranteHeures', x);
    return x.nom;
  });
  journaliser_(s, '40 Heures : inscription retirée', nom + ' – ' + heureLongueQh_(p.heure));
  return listerQhRoute_(p, s);
}
/** Mail personnel à tous les inscrits qui ont une adresse ({nom}, {heures}). */
function ecrireQhRoute_(p, s) {
  feuilleQh_();
  var l = adorateursQh_().filter(function (x) { return x.email && heuresDe_(x).length; }), quota = MailApp.getRemainingDailyQuota();
  if (!l.length) throw erreur_('INVALIDE', 'Aucun inscrit avec une adresse e-mail.');
  if (l.length > quota) throw erreur_('QUOTA', 'Quota Gmail insuffisant aujourd\'hui : ' + quota + ' envois restants pour ' + l.length + ' inscrits.');
  var opts = optionsEnvoi_(), n = 0;
  l.forEach(function (x) {
    var ctx = { nom: x.nom, heures: listeHeuresQh_(heuresDe_(x)) }, corps = remplirModeleServeur_(p.corps, ctx);
    try { GmailApp.sendEmail(x.email, remplirModeleServeur_(p.sujet, ctx), corpsTexte_(corps, p.signature), { name: opts.name, from: opts.from, htmlBody: corpsHtml_(corps, p.signature) }); n++; }
    catch (e) { console.error('40 Heures, mail à tous', e); }
  });
  journaliser_(s, '40 Heures : mail aux inscrits', String(n));
  return { nb: n, echecs: l.length - n };
}

// ─── Chaque matin : résumé, rappel, remerciement ; effacement un mois après ───

function assurerQh_() {
  try {
    if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'quaranteHeuresMatin'; }))
      ScriptApp.newTrigger('quaranteHeuresMatin').timeBased().everyDays(1).atHour(8).inTimezone(RDV_ZONE).create();
  } catch (e) { console.error('assurerQh_', e); }
}
function envoyerTousQh_(champ, liste, fabriquer) {
  var n = 0;
  liste.forEach(function (x) {
    if (MailApp.getRemainingDailyQuota() <= QH_QUOTA_GARDE || !fabriquer(x)) return;   // le reste part le lendemain
    n++;
    verrou_(function () { var y = adorateursQh_().filter(function (z) { return z.id === x.id; })[0]; if (y) { y[champ] = maintenant_(); ecrireLigne_('QuaranteHeures', y); } });
  });
  return n;
}
function quaranteHeuresMatin() {
  if (!db_().getSheetByName('QuaranteHeures')) return;
  var e = editionQh_(), auj = aujourdhui_(), r = qhReglages_();
  var avecMail = adorateursQh_().filter(function (x) { return x.email && heuresDe_(x).length; });
  if (auj === e.samedi || auj === e.dimanche) envoyerTousQh_('rappel_le', avecMail.filter(function (x) { return !x.rappel_le && jourRdv_(x.maj_le) < auj; }), function (x) {
    var l = heuresDe_(x);
    return mailQh_(x, 'Rappel : vos heures d\'adoration pendant les 40 Heures', 'Bonjour ' + x.nom + ',\n\nLes 40 Heures commencent dimanche à 20 h. Nous vous rappelons votre adoration :\n\n' + listeHeuresQh_(l) + '\n\n' + QH_LIEU +
      (deNuitQh_(l) ? '\n' + QH_PORTE : '') + '\n\nEn cas d\'empêchement, merci de le signaler dès maintenant, pour que le Saint Sacrement ne reste pas seul :\n[Bouton : ' + B_QH + ']\n\n' + FORMULE_FIN, boutonQh_(x));
  });
  if (auj === e.cendres || auj === e.lendemain) envoyerTousQh_('merci_le', avecMail.filter(function (x) { return !x.merci_le; }), function (x) {
    return mailQh_(x, 'Merci pour les 40 Heures', 'Bonjour ' + x.nom + ',\n\nMerci d\'avoir veillé auprès du Saint Sacrement pendant les 40 Heures. Grâce à vous et à tous les adorateurs, Notre Seigneur a été adoré de jour comme de nuit.\n\nNous vous souhaitons un saint Carême.\n\n' + FORMULE_FIN);
  });
  if (r.ouvert && Date.now() < e.fin.getTime()) {
    var b = bilanQh_(heuresQh_());
    var texte = b.vides || b.seules ? b.personnes + (b.personnes > 1 ? ' inscrits' : ' inscrit') + ' · ' + b.vides + (b.vides > 1 ? ' heures vides' : ' heure vide') + ' · ' + b.seules + ' avec un seul adorateur'
      : 'Toutes les heures sont assurées (' + b.personnes + ' inscrits)';
    destinatairesCure_().forEach(function (u) { notifier_(u.id, '40 Heures : résumé du jour', texte, '#/40-heures'); });
  }
}
function entretienQh_() {
  if (!db_().getSheetByName('QuaranteHeures')) return;
  var a = editionQh_().annee;   // passe à l'année suivante un mois après la fin
  verrou_(function () {
    var f = feuille_('QuaranteHeures');
    lignes_('QuaranteHeures').filter(function (x) { return String(x.annee) < a; }).reverse().forEach(function (x) { f.deleteRow(x._ligne); });
    oublierLignes_();
  });
}
