/**
 * Vérification de l'installation : chaque fichier du serveur est-il présent et complet ?
 * Dans Apps Script : choisir la fonction « verifierFichiers » en haut, puis « Exécuter ».
 * Le journal (en bas) liste les fichiers manquants ou coupés au collage.
 * Pour chaque fichier : [première fonction, dernière fonction, nombre de lignes attendu].
 */
var FICHIERS_ATTENDUS = {
    'AFaire.gs': ['aFaireApp_', 'aFaireEspace_', 56],
    'Acces.gs': ['accesComplet_', 'verifierFilAttribue_', 215],
    'AccordBapteme.gs': ['sensAccord_', 'inf0Jeton_', 193],
    'Agenda.gs': ['calendrier_', 'chercherRendezVous_', 126],
    'Catechisme.gs': ['feuilleCate_', 'mailPaiementCate_', 474],
    'Catechumenes.gs': ['prenomNom_', 'exportCatechumenes_', 130],
    'Code.gs': ['doGet', 'compteurEcran_', 1058],
    'Comptes.gs': ['feuilleComptes_', 'entretienComptes_', 790],
    'Confirmands.gs': ['confessionDe_', 'changerTypeConf_', 244],
    'Contact.gs': ['recevoirContactPublic_', 'rangerContact_', 53],
    'Contacts.gs': ['sansAccentsC_', 'contactsRoute_', 991],
    'CorUnum.gs': ['feuilleCor_', 'menageCorRoute_', 1263],
    'Courrier.gs': ['aliasDisponible_', 'commenterMail_', 273],
    'DemandesSite.gs': ['feuilleDemandesSite_', 'entretienDemandesSite_', 215],
    'Diffusion.gs': ['notifsAnnonces_', 'changerAbonnementNewsletter_', 103],
    'Documents.gs': ['racine_', 'deplacerDocument_', 142],
    'Dossiers.gs': ['anneeScolaire_', 'photoDossier_', 677],
    'Entretien.gs': ['assurerEntretien_', 'sauvegardesRoute_', 102],
    'Espace.gs': ['feuilleEsp_', 'pushEspace_', 953],
    'Extraits.gs': ['feuilleExtraits_', 'supprimerExtrait_', 178],
    'Feuille.gs': ['dateFeuille_', 'chantsFeuilleMesse_', 59],
    'Fiances.gs': ['urlFiances_', 'actionFiancesPublic_', 343],
    'Fonctions.gs': ['fonctionsApp_', 'ecrireFonctionsRoute_', 62],
    'Formulaires.gs': ['feuilleEnvois_', 'entretienEnvois_', 296],
    'Foyers.gs': ['conjointDe_', 'actesFoyer_', 154],
    'HelloAsso.gs': ['haReglages_', 'separerPrenomNom_', 287],
    'HorsLigne.gs': ['horsLigneFiches_', 'horsLigneFiches_', 42],
    'Installation.gs': ['installer', 'reinitialiserAdmin', 179],
    'Intentions.gs': ['intId_', 'offrandeTexte_', 306],
    'Liturgie.gs': ['commentairesBible_', 'verifierReleveOrdo_', 347],
    'Livres.gs': ['feuilleCommandes_', 'mailCommande_', 194],
    'Livret.gs': ['livretsTous_', 'envoyerLivret_', 121],
    'LivretMariage.gs': ['livretMariageStock_', 'livretsMariageEnRetard_', 121],
    'Lots.gs': ['idsLot_', 'paroissiensLotRoute_', 209],
    'Modeles.gs': ['modeles_', 'courrierRoute_', 109],
    'Newsletter.gs': ['nlReglages_', 'annulerNewsletter_', 413],
    'Priere.gs': ['feuillePrieres_', 'entretienPrieres_', 158],
    'Profil.gs': ['contient_', 'mesInscriptions_', 173],
    'Propositions.gs': ['feuillesProps_', 'envoyerEtapesDuJour', 182],
    'Push.gs': ['b64url_', 'envoyerPushMasse_', 177],
    'QuaranteHeures.gs': ['paquesQh_', 'entretienQh_', 289],
    'Recherche.gs': ['rechercheGlobale_', 'ecrirePrefsAccueil_', 107],
    'Registres.gs': ['registreDuType_', 'registresRoute_', 108],
    'RendezVous.gs': ['feuillesRdv_', 'entretienRdv_', 437],
    'Retraites.gs': ['feuilleRet_', 'mailConfirmationRetraite_', 400],
    'Rgpd.gs': ['rgpdListe_', 'rgpdRoute_', 160],
    'Sacrements.gs': ['demanderSacrementApp_', 'ecrireCausesDons_', 137],
    'Sacristie.gs': ['actionSacristie_', 'sacristieMois_', 188],
    'Site.gs': ['siteChemin_', 'siteTester_', 308],
    'Statistiques.gs': ['statSacrements_', 'statistiquesRoute_', 77],
    'Stockage.gs': ['proprietesReelles_', 'ecrireStock_', 76],
    'Tri.gs': ['triReglages_', 'triDuFil_', 274]
};
function verifierFichiers() {
  var g = (function () { return this; })(), manquants = [], coupes = [];
  Object.keys(FICHIERS_ATTENDUS).forEach(function (f) {
    var x = FICHIERS_ATTENDUS[f], debut = typeof g[x[0]] === 'function', fin = typeof g[x[1]] === 'function';
    if (!debut && !fin) manquants.push(f + ' (' + x[2] + ' lignes)');
    else if (!fin) coupes.push(f + ' : la fin manque (le fichier complet fait ' + x[2] + ' lignes)');
  });
  var r = (manquants.length ? 'FICHIERS MANQUANTS (à créer : Fichier → + → Script, avec ce nom) :\n  ' + manquants.join('\n  ') + '\n' : '') +
          (coupes.length ? 'FICHIERS INCOMPLETS (tout sélectionner, supprimer, recoller le fichier entier) :\n  ' + coupes.join('\n  ') + '\n' : '') +
          (!manquants.length && !coupes.length ? 'Tout est en place : ' + Object.keys(FICHIERS_ATTENDUS).length + ' fichiers complets.' : '');
  Logger.log(r);
  return r;
}
var EMPREINTE_Verification = 'fcca625e35';   // version de ce fichier, écrite par outils/maj-verification.js : ne pas modifier
