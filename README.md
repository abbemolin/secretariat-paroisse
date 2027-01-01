# Secrétariat – Paroisse personnelle La Croix glorieuse

Appli de secrétariat paroissial pour **téléphone et ordinateur** (installable comme une appli).
Tout repose sur le **compte Gmail de la paroisse** (`saintlouisenville67@gmail.com`) : courrier, agenda public, Drive.
Les utilisateurs (curé, vicaire, secrétaire) ont leur **propre compte dans l'appli**, sans compte Google.

```
  Site croix-glorieuse.org                    Compte Gmail de la paroisse
 ┌──────────────────────────┐               ┌───────────────────────────────────────┐
 │ Formulaires de demande   │──── envoi ──▶ │ Script Apps Script (le « serveur »)   │
 │ baptême, mariage,        │               │  ├─ Gmail  : boîte + envoi en tant que │
 │ catéchumène, confirmand  │               │  │           secretariat@…            │
 └──────────────────────────┘               │  ├─ Agenda : agenda public            │
 ┌──────────────────────────┐               │  ├─ Drive  : Secrétariat – La Croix…  │
 │ Appli (GitHub Pages)     │◀── HTTPS ───▶ │  ├─ Contacts : groupes (envois)       │
 │ identifiant + mot de passe│              │  └─ Sheets : base de données          │
 └──────────────────────────┘               └───────────────────────────────────────┘
```

## Contenu

| Dossier | Rôle |
|---|---|
| `backend/` | Le serveur Apps Script (52 fichiers `.gs` + `appsscript.json`), collés à la main dans l'éditeur |
| `app/` | L'appli (React), publiée sur GitHub Pages |
| `formulaires/` | Les pages publiques (formulaires de demande, dépôt de pièces, fiancés, paiement, rendez-vous…), publiées avec l'appli |
| `espace/` | L'app des paroissiens (publiée depuis `abbemolin/croix-glorieuse-app`) |
| `outils/`, `tests/` | Vérification des fichiers du serveur et tests (lancés avant chaque mise en ligne) |

## Ce que fait l'appli

- **Courrier** : boîte du Gmail paroisse, tout le monde voit tout. Envoi toujours depuis **secretariat@croix-glorieuse.org**.
  Signatures au modèle de la paroisse (une par personne + une « Paroisse »), réponses types, **attribution** d'un mail
  avec notification, liste « Mes mails », statuts (À traiter / En cours / Traité), **commentaires internes**,
  transformer un mail en **dossier** ou en **rendez-vous**, **envois groupés** à un groupe de contacts (Gmail jusqu'à 100 personnes, Brevo au-delà).
- **Contacts** : Google Contacts du compte paroisse, modifiés dans les deux sens (fiches, **foyers**, groupes), **import** du tableau
  des contacts (sans Colmar, couples séparés), **doublons** à fusionner, contacts et **groupes automatiques** tenus à jour toutes les heures
  d'après le catéchisme, Cor Unum, le catéchuménat et les dossiers (jamais les obsèques), fiche reliée à tout ce qui la concerne dans l'appli.
- **Agenda** : l'agenda public (affiché sur le site), vues jour / semaine / mois. Fixer la date d'un dossier y crée
  l'événement **sans nom** (« Baptême », « Mariage », « Obsèques »…) ; déplacer l'événement met le dossier à jour, et inversement.
- **Dossiers** : baptême, mariage, obsèques, catéchumène adulte, confirmand adulte — étapes à cocher, informations,
  documents à recevoir (avec dépôt du fichier), rencontres avec présences (catéchumènes, confirmands), pièces rangées
  dans le Drive (`Dossiers/<Type>/<Année>`), mails rattachés, historique.
  Génère l'**extrait de baptême B14** et le **B6 – entrée en catéchuménat** (formulaires reproduits, sur papier blanc),
  et l'extrait du registre des sépultures. Le n° d'acte est saisi à la main.
- **Rendez-vous avec le curé** (première communion, `RendezVous.gs`) : plages ouvertes au coup par coup, réservation en ligne par un lien envoyé par mail
  (`rendez-vous/`), agenda Google à part « Rendez-vous du curé », confirmation, rappel la veille, déplacement ou annulation par les parents jusqu'à la veille.
- **40 Heures** (`QuaranteHeures.gs`, curé, vicaire, secrétaire) : inscriptions à l'adoration, 46 heures calculées chaque année, deux adorateurs par heure ; page du site `/40-heures/`
  (dépôt `site-croix-glorieuse`, adresse stable `secretariat.croix-glorieuse.org/40-heures/`) ; confirmation, rappel, remerciement, planning, affiche.
- **Documents** : Drive du secrétariat (Dossiers, Modèles, Partage) + vue **« À ranger »** pour reclasser le reste du Drive.
- **Partitions** (tuile Liturgie, ouverte à toute l'équipe), onglet **Messe** : n'importe quelle messe du missel de 1962, cherchée par son nom ou par sa date ;
  livret composé selon les règles de la paroisse (Kyriale selon la classe et le temps, Credo III, *Ite missa est*, préface
  en partition seule — toutes les préfaces du Missel de 1962 et des usages locaux, 3 tons —, oraisons latines traduites, antienne mariale du temps), pièces à cocher, choix entre deux mélodies
  (retenu pour la messe), taille des oraisons, **aperçu A4**, **PDF**, rangement dans le Drive (`Partage/Livrets`) et
  **envoi** à un groupe de contacts. Partitions et textes : données publiques de l'AppMesse (`data/livret/`).
  Onglet **Vêpres** : les Vêpres du soir d'un jour (calendrier propre, premières Vêpres la veille des fêtes), notées par
  l'AppMesse (`data/breviaire/…/Vespera-gregorien.json`) : antiennes notées, psaumes et Magnificat (ton noté sur le 1er
  verset, puis texte pointé latin | français en deux colonnes), hymne notée strophe par strophe avec sa traduction,
  capitule et oraison (le texte seul) en latin | français, verset et *Benedicamus Domino* notés (sans
  *Domine exaudi*, *Fidelium animæ* ni mémoires ; *Deus in adjutorium* en texte, sans titre), sans aucun trait ; toutes les portées à la même taille ;
  traduction de l'hymne en vers à droite de chaque strophe ; les traductions suivent la taille des textes. PDF de
  8 pages A4 au plus (marges de 8 mm, puis espacements, portées et textes réduits peu à peu si besoin). Antienne sans partition dans
  l'office : retrouvée dans GregoBase par son texte. Même aperçu, PDF, Drive et envoi.
- **Site** (tuile, curé, vicaire, secrétaire) : éditeur du site croix-glorieuse.org (dépôt `abbemolin/site-croix-glorieuse`).
  Pages en blocs (texte riche, photo, galerie, cartes, colonnes, boutons, encadré, questions/réponses, fichier, contact et lieu,
  prochaines dates de l'agenda, intégration YouTube/HelloAsso/Google Maps, blocs réutilisables), aperçu fidèle à droite (téléphone / ordinateur),
  brouillons partagés sur le serveur (Drive « Site – brouillons ») avec verrou, annuler/rétablir, menu par glisser-déposer,
  accueil (grande photo, actions, blocs en plus, bandeau d'avis, fenêtre d'accueil), actualités (programmées, épinglées, reliées à l'agenda),
  photothèque (WebP, recadrage, point d'intérêt, Google Drive, texte alternatif), corbeille 30 jours, publication des éléments cochés en un envoi
  (contrôle des liens et des textes alternatifs), journal. Clé GitHub : Site → Réglages (sinon celle de Réglages → Liturgie).
  **Sons** (podcasts, contes) : séries et épisodes (élément `sons` = `contenu/sons.json`, brouillon et publication comme les pages),
  MP3 envoyés dans un dépôt à part, `abbemolin/sons-croix-glorieuse` (GitHub Pages ; adresse modifiable dans Site → Réglages), 15 Mo au plus,
  **allégés dans le navigateur** si besoin (voix : mono 64 kbit/s ; musique : stéréo jusqu'à 128 kbit/s), épisodes masqués ou programmés,
  fichiers inutilisés supprimables (jamais un fichier encore utilisé). Bloc **« Audio »** : une série ou un épisode dans une page ;
  sur le site, **lecteur en bas de l'écran qui continue quand on change de page** (`gabarit/lecteur.js`), reprise là où on s'était arrêté,
  commandes du téléphone écran verrouillé. Dans l'appli, un lecteur commun (`app/src/lecteur.jsx`) continue d'une page à l'autre.
  Bloc « Formulaire » : lettre du dimanche et CEA (envoyés à Brevo), « Écrire au secrétariat » (`public.contact`, `Contact.gs` :
  le message arrive dans le Courrier, non lu, libellé « Site web », répondre = répondre à la personne), et des **demandes courtes**
  (baptême enfant/adulte, mariage, première communion, profession de foi, confirmation : `public.demandeSite`, `DemandesSite.gs`) qui
  arrivent dans Formulaires → « Demandes du site » ; le secrétariat envoie ensuite le formulaire complet (prérempli). Bloc « Carte avec bouton » pour HelloAsso / Google Forms.
- **Notifications** : dans l'appli (cloche) et **sur le téléphone** (à activer dans Mon compte).
- **Réglages** : paroisse, signatures, réponses types, journal de toutes les actions.
- Rôles : **Administrateur** (tout), **Curé / prêtre** (courrier, agenda, dossiers, documents), **Secrétaire** (idem + réglages).

---

## Installation (≈ 30 minutes, une seule fois)

### Avant de commencer — vérifier l'alias d'envoi

Dans Gmail (compte paroisse) → ⚙️ → *Voir tous les paramètres* → **Comptes et importation** → *Envoyer des e-mails en tant que* :
`secretariat@croix-glorieuse.org` doit y figurer. **Sans cet alias, l'appli refuse d'envoyer** (pour ne jamais exposer l'adresse @gmail.com).

### 1. Le serveur (Google Apps Script)

1. Connecté au **compte Gmail de la paroisse**, ouvrez <https://script.google.com> → **Nouveau projet** → nommez-le « Secrétariat paroisse ».
2. ⚙️ **Paramètres du projet** → cochez *Afficher le fichier manifeste « appsscript.json »*.
3. Dans l'éditeur, créez les fichiers (bouton **+** → Script) et collez le contenu de `backend/` :
   `Code.gs`, `Push.gs`, `Courrier.gs`, `Agenda.gs`, `Dossiers.gs`, `Documents.gs`, `Installation.gs`, puis remplacez `appsscript.json`.
   *(Ou, avec l'outil `clasp` : `clasp create --type webapp` puis `clasp push` dans `backend/`.)*
4. **Services** (+) → ajoutez **People API** (si ce n'est pas déjà fait par le manifeste).
5. Sélectionnez la fonction **`installer`** → **Exécuter**. Autorisez l'accès
   (« Google n'a pas validé cette application » : *Paramètres avancés → Accéder à Secrétariat paroisse*, c'est votre propre script).
   Le journal d'exécution affiche :
   - le **mot de passe provisoire** du compte `florent` (administrateur) ;
   - la vérification de l'alias, de l'agenda public et des groupes de contacts.
6. **Déployer → Nouveau déploiement** → **Application Web** — Exécuter en tant que : **Moi** — Accès : **Tout le monde** → copiez l'**URL** (finit par `/exec`).

> « Tout le monde » rend l'adresse joignable (nécessaire pour l'appli et les formulaires du site), pas les données : chaque action de l'appli exige une connexion.

### 2. L'appli (GitHub Pages)

1. Créez un dépôt GitHub (ex. `secretariat-paroisse`) et envoyez-y **tout ce dossier**.
2. **Settings → Secrets and variables → Actions → Variables** → nouvelle variable `API_URL` = l'URL `/exec`.
3. **Settings → Pages → Source : GitHub Actions**. Chaque envoi sur `main` redéploie (onglet *Actions*).
4. L'appli est à `https://<compte>.github.io/secretariat-paroisse/`.
5. Dans l'appli → **Réglages → Paroisse** → *Adresse des icônes de signature* :
   `https://<compte>.github.io/secretariat-paroisse/signature` (icônes bleues des signatures, comme vos signatures actuelles).

### 3. Les formulaires du site

```bash
cd formulaires
python3 generer.py "https://script.google.com/macros/s/…/exec"
```

Cela produit `formulaire-bapteme.html`, `formulaire-mariage.html`, `formulaire-catechumene.html`, `formulaire-confirmand.html`.
Dans l'éditeur IONOS, ajoutez sur chaque page un bloc **« Code HTML »** (ou *Widget HTML*) et collez-y le contenu du fichier.
Les demandes arrivent dans **Dossiers** et chaque utilisateur reçoit une notification. Pas de formulaire pour les obsèques (saisie dans l'appli).
Protection : case de consentement RGPD, champ piège anti-robots, 20 demandes par heure au maximum.

### 4. Premiers pas

1. Connectez-vous avec `florent` + mot de passe provisoire → **Mon compte** → changez-le, puis **Activer les notifications**.
2. **Utilisateurs** → créez `guillaume` (Curé / prêtre, signature « Abbé Guillaume LE GALL ») et `bertille` (Secrétaire, signature « Bertille BAUER »).
3. **Réglages** → vérifiez les signatures et les réponses types.
4. **Documents → À ranger** → reclassez peu à peu le Drive existant dans `Modèles`, `Partage`, etc.
5. Sur chaque téléphone : ouvrir l'adresse → *Ajouter à l'écran d'accueil* → ouvrir depuis l'icône → *Mon compte → Activer les notifications*.

---

## Mettre à jour

- **Serveur** : recollez dans l'éditeur Apps Script les fichiers modifiés (en ouvrant **le fichier du même nom** : jamais dans un autre),
  puis **Déployer → Gérer les déploiements → ✏️ → Nouvelle version**. L'URL reste la même (ne faites pas « Nouveau déploiement »).
  Contrôle : fonction `verifierFichiers` (Verification.gs) → « Tout est en place ». Si `FEUILLES` a changé, relancez `installer()`.
  **Serveur à jour ?** Chaque fichier modifié porte à sa dernière ligne sa version (`var EMPREINTE_… = '…'`, écrite par `node outils/maj-verification.js`).
  L'appli la compare à ce que le serveur annonce : le curé et les administrateurs voient le bandeau « Le serveur n'est pas à jour » avec les fichiers à coller.
- **Serveur envoyé par GitHub** (`.github/workflows/serveur.yml`, en service dès que le secret `CLASPRC_JSON` existe) : à chaque fusion sur `main`
  qui touche à `backend/`, GitHub télécharge ce qui est dans Apps Script, le compare au dépôt, envoie tous les fichiers, publie une nouvelle version
  sur le même déploiement, puis contrôle le serveur en ligne. Voir « Envoi du serveur par GitHub » ci-dessous. Le collage à la main reste possible.
- **Après l'arrivée de Contacts.gs** (droit d'écrire dans Google Contacts) : dans l'éditeur, sélectionnez la fonction `autoriserContacts`, ▶ Exécuter, acceptez le nouveau droit, puis nouvelle version du déploiement.
- **Appli** : envoyez sur `main`, GitHub redéploie.
- **Ajouter une étape, un champ ou un document à un type de dossier** : `app/src/types.js` (un seul endroit).

## Envoi du serveur par GitHub

**Ce que fait GitHub à chaque envoi** (onglet Actions → « Envoyer le serveur vers Apps Script ») :
1. lance les tests ; vérifie que l'autorisation est bien celle de `saintlouisenville67@gmail.com` (le serveur tourne au nom de ce compte) ;
2. télécharge les fichiers présents dans Apps Script et les compare au dépôt. **Refus** si un fichier a un contenu que le dépôt n'a jamais eu
   (modifié dans l'éditeur), si un fichier n'existe que dans l'éditeur, ou si les autorisations (`appsscript.json`) changent : rien n'est écrasé ;
3. refuse aussi près de la limite de 200 versions de Google (avertissement à partir de 160) ;
4. envoie les fichiers, publie une nouvelle version sur le déploiement existant (même adresse `/exec`) ;
5. contrôle en ligne : le serveur répond, lit sa base, et chaque fichier suivi est dans la version attendue (`public.version`) ;
6. si l'envoi ou le contrôle échoue : remet les fichiers d'avant et la version d'avant.

**À la main** : Actions → « Envoyer le serveur vers Apps Script » → *Run workflow* → `verifier` (ne change rien : compte, accès, comparaison,
nombre de versions) ou `envoyer`. La case « Remplacer aussi un fichier modifié dans l'éditeur » passe outre le refus du point 2 (pas pour les autorisations).

**Mise en service (une fois)**
1. Avec le compte de la paroisse : <https://script.google.com/home/usersettings> → « API Google Apps Script » → activée.
2. Sur un ordinateur où Node.js est installé : `npx @google/clasp@3.4.1 login`. Le navigateur s'ouvre : choisir **saintlouisenville67@gmail.com**, autoriser.
   Le fichier `.clasprc.json` est créé dans le dossier personnel (`C:\Users\<nom>\.clasprc.json` sous Windows, `~/.clasprc.json` sinon).
3. GitHub → dépôt → Settings → Secrets and variables → Actions → *New repository secret* : nom `CLASPRC_JSON`, valeur = tout le contenu de ce fichier.
   Puis supprimer le fichier de l'ordinateur. Ce contenu est une clé : ne la coller nulle part ailleurs (ni dans une conversation).
4. Actions → « Envoyer le serveur vers Apps Script » → *Run workflow* → `verifier`. Si tout est vert : `envoyer`.

**À savoir**
- La clé permet de gérer les projets Apps Script du compte (et donc le code qui tourne avec ses droits). Pour la retirer :
  <https://myaccount.google.com/permissions> → « clasp » → Supprimer l'accès, et supprimer le secret dans GitHub.
- Google garde 200 versions par projet : de temps en temps, éditeur Apps Script → Historique du projet → « Supprimer des versions de manière groupée ».
- Un changement d'autorisations (`oauthScopes`) se fait toujours à la main dans l'éditeur (Google demande l'accord du compte), puis on relance l'envoi.
- Ne plus modifier le serveur dans l'éditeur : l'envoi suivant le refuserait (ou, forcé, l'effacerait).

## Bon à savoir

- **Quotas Gmail gratuits** : ~100 destinataires par jour pour les envois faits par script : au-delà de 100 destinataires, les envois groupés passent par Brevo (expéditeur secretariat@, lien de désinscription, sans pièce jointe).
- **Événements récurrents** (messes) : visibles, mais modifiables seulement dans Google Agenda.
- **Agenda public** : les célébrations des dossiers y apparaissent **sans nom** ; ne mettez rien de personnel dans le titre ou la description d'un événement.
- **Notifications téléphone** : iPhone = iOS 16.4 minimum, appli ajoutée à l'écran d'accueil. Android et ordinateur : Chrome, Edge, Firefox.
- **Sécurité** : mots de passe hachés, blocage après 5 essais, sessions de 30 jours, compte désactivé coupé immédiatement, journal de toutes les actions.
- **RGPD** : les dossiers de sacrements contiennent des données sensibles (appartenance religieuse). Ne créez des comptes qu'aux personnes qui en ont besoin et désactivez-les à leur départ.
- **Démonstration** : ajoutez `?demo` à l'adresse de l'appli pour la parcourir avec des données fictives.

## Développement local

```bash
cd app && npm install && npm run dev    # http://localhost:5173/?demo
```
