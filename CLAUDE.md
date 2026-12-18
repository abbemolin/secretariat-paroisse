# Consignes pour travailler dans ce dépôt (secrétariat de La Croix glorieuse)

## Le serveur Apps Script (dossier `backend/`)
- **Le dépôt est la seule source** des fichiers `.gs`. Florent les colle à la main dans l'éditeur Apps Script (pas de clasp, pas de mise à jour automatique), puis publie une nouvelle version du déploiement.
- Toute modification du serveur se fait **ici**, jamais seulement dans l'éditeur Apps Script : un fichier collé depuis le dépôt efface ce qui n'existe que dans l'éditeur.
- Avant de donner des fichiers `.gs` à coller, partir de `origin/main` à jour. Si Florent signale ou colle un fichier qui diffère du dépôt, reporter d'abord la différence dans le dépôt.
- Après toute modification d'un `.gs` : `node outils/maj-verification.js` (met à jour `backend/Verification.gs`), puis `sh outils/tests.sh` (la mise en ligne échoue sinon). Donner aussi `Verification.gs` à coller.

## Fonctions ajoutées d'abord dans l'éditeur, maintenant dans le dépôt
- **Compteur de l'écran Macro Deck** (téléphone du bureau) : action `compteur.ecran` dans `doPost` (`Code.gs`), fonction `compteurEcran_(cle)`. Protégée par la propriété du script `CLE_ECRAN`. Ne renvoie que des nombres et la dernière demande : demandes de baptême du site à l'état « nouvelle » et intentions de messe en attente (Supabase).

## Habitudes
- Florent écrit en français, préfère qu'on lui pose les questions avant de construire (« demande-moi »).
- Demandes de fusion : les fusionner sans redemander son accord.
