# Consignes pour travailler dans ce dépôt (secrétariat de La Croix glorieuse)

## Le serveur Apps Script (dossier `backend/`)
- **Le dépôt est la seule source** des fichiers `.gs`. Depuis le 1er janvier 2027, **GitHub les envoie lui-même** dans Apps Script et publie la nouvelle version à chaque fusion qui touche à `backend/` (voir plus bas). Le collage à la main dans l'éditeur ne sert plus qu'en secours.
- Toute modification du serveur se fait **ici**, jamais seulement dans l'éditeur Apps Script : un fichier collé depuis le dépôt efface ce qui n'existe que dans l'éditeur.
- Si Florent signale un fichier de l'éditeur qui diffère du dépôt, reporter d'abord la différence dans le dépôt (l'envoi refuse d'écraser un contenu inconnu). Ne jamais mettre dans le dépôt, qui est public, un fichier de l'éditeur qui contient une clé.
- Après toute modification d'un `.gs` : `node outils/maj-verification.js` (met à jour `backend/Verification.gs`), puis `sh outils/tests.sh` (la mise en ligne et l'envoi du serveur échouent sinon).
- `maj-verification.js` écrit aussi la **version** de chaque fichier modifié (dernière ligne `var EMPREINTE_… = '…'`, ne pas la modifier à la main) et `app/src/empreintes.json` : l'appli affiche au curé et aux administrateurs les fichiers qui restent à coller (action `serveur.version`). Un fichier jamais modifié depuis le 1er janvier 2027 (`outils/empreintes-depart.json`) n'a pas de version.

## Envoi du serveur par GitHub (`.github/workflows/serveur.yml`, depuis le 1er janvier 2027)
- **En service** : secret `CLASPRC_JSON` posé par Florent, premier envoi réussi le 1er janvier 2027 (version 110). Si un jour l'étape « Autorisation Google » dit que le secret manque ou que le compte n'est pas le bon, le collage à la main redevient la règle (dire à Florent quels fichiers coller) jusqu'à ce qu'il refasse `clasp login`.
- À chaque fusion qui touche à `backend/` : comparaison au contenu d'Apps Script, envoi, nouvelle version, contrôle en ligne (`public.version`), retour en arrière en cas d'échec. Regarder le résultat dans l'onglet Actions après chaque fusion et le dire à Florent. Google garde 200 versions par projet : prévenir Florent quand l'envoi avertit (à partir de 160) ; lui seul peut en supprimer, dans l'éditeur.
- L'envoi est refusé si un fichier du serveur a un contenu inconnu du dépôt ou si `oauthScopes` change (`outils/envoi-serveur.mjs`, `tests/test-envoi-serveur.js`). Ne jamais demander ni manipuler le contenu de `.clasprc.json` : c'est Florent qui le met dans les secrets.

## Fonctions ajoutées d'abord dans l'éditeur, maintenant dans le dépôt
- **Compteur de l'écran Macro Deck** (téléphone du bureau) : action `compteur.ecran` dans `doPost` (`Code.gs`), fonction `compteurEcran_(cle)`. Protégée par la propriété du script `CLE_ECRAN`. Ne renvoie que des nombres, la dernière demande et les intentions du jour : demandes de baptême du site à l'état « nouvelle », intentions de messe en attente (Supabase), et `messes_jour` (intentions validées des messes d'aujourd'hui : heure + texte, 80 caractères, † pour un défunt ; pour l'écran de veille).

## Habitudes
- Florent écrit en français, préfère qu'on lui pose les questions avant de construire (« demande-moi »).
- Demandes de fusion : les fusionner sans redemander son accord.
