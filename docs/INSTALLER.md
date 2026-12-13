# Installer l'outil Cotisations pour votre structure

> **Mis à disposition gratuitement et sans contrepartie.** Si l'outil vous rend service, vous pouvez, si vous le souhaitez,
> faire un don : il est versé directement à une mosquée, sans intermédiaire : https://www.helloasso.com/associations/association-cultuelle-musulmane-vendomoise/formulaires/8

> **Ce qui est mis à disposition, c'est l'outil (l'interface), vide.** Vos données (adhérents, téléphones, versements)
> restent **chez vous**, dans **votre propre** base Supabase, que vous créez à l'étape 2. Seuls **vos responsables** y ont accès.
> Ni les auteurs de l'outil, ni les autres structures ne peuvent les voir.

L'outil sert à suivre les **adhérents** et leurs **cotisations** : qui a donné, combien, comment, à qui, quand ; les **mois manquants**
pour ceux qui ont un virement mensuel ; et les **relances** (WhatsApp, SMS, e-mail, appel) avec leur historique. Aucun montant n'est imposé.

Durée : **environ 1 heure**, sans connaissances techniques. Tout est gratuit (offres gratuites de GitHub, Supabase et Cloudflare).
Vous pouvez aussi confier l'installation à Claude : voir l'[annexe](#13-annexe--faire-toute-linstallation-avec-claude).

## En bref : ce que vous allez faire

1. **Créer un compte GitHub** et copier le dépôt : GitHub garde **votre copie du programme** et la met à jour chaque nuit.
2. **Créer un compte Supabase** : c'est **votre base de données** (adhérents, versements, relances) et la gestion des connexions.
3. **Relier GitHub à Supabase** (quelques codes à copier-coller) pour que les mises à jour arrivent toutes seules.
4. **Créer un compte Cloudflare** : il **met votre site en ligne** à une adresse propre à votre structure.
5. **Créer le compte administrateur** puis, dans l'écran **Structure** : nom, couleur, **période** (année civile ou scolaire), modes de paiement,
   **lien HelloAsso** et message de relance.
6. **Créer les comptes** des autres responsables (trésorier, permanence…).
7. **Importer vos adhérents** depuis Excel, ou les saisir, avec leur **engagement** (ex. 35 € par mois par virement permanent).
8. **Chaque mois** : pointer les virements reçus en une fois ; saisir les versements en espèces ou par chèque.
9. **Relancer** ceux qui ont des mois manquants, un par un, depuis votre téléphone.

## Sommaire

0. [Ce qu'il vous faut](#0-ce-quil-vous-faut)
1. [Copier le dépôt sur GitHub](#1-copier-le-dépôt-sur-github)
2. [Créer la base de données (Supabase)](#2-créer-la-base-de-données-supabase)
3. [Régler GitHub (mise à jour automatique)](#3-régler-github-mise-à-jour-automatique)
4. [Créer le site (Cloudflare Pages)](#4-créer-le-site-cloudflare-pages)
5. [Compte administrateur et réglages de la structure](#5-compte-administrateur-et-réglages-de-la-structure)
6. [Les comptes et leurs droits](#6-les-comptes-et-leurs-droits)
7. [Importer ou saisir les adhérents](#7-importer-ou-saisir-les-adhérents)
8. [Chaque mois : pointage et versements](#8-chaque-mois--pointage-et-versements)
9. [Relances](#9-relances)
10. [Protection des données](#10-protection-des-données)
11. [Mises à jour, suggestions et dépannage](#11-mises-à-jour-suggestions-et-dépannage)
12. [Licence](#12-licence)
13. [Annexe : faire toute l'installation avec Claude](#13-annexe--faire-toute-linstallation-avec-claude)

## 0. Ce qu'il vous faut

- Une **adresse e-mail de la structure** (pas une adresse personnelle), qui servira pour les trois comptes ci-dessous.
- Un ordinateur avec Chrome, Edge ou Firefox.
- Pour l'administrateur : un **téléphone portable** (son numéro sert d'identifiant de connexion).

## 1. Copier le dépôt sur GitHub

1. Créez un compte sur [github.com](https://github.com) avec l'e-mail de la structure, et activez la double authentification.
2. Connecté, ouvrez **https://github.com/waqf-dev/cotisations-libre**.
3. Cliquez **Fork** → gardez le nom `cotisations-libre` → **Create fork**. Vous avez maintenant votre copie.

Ne modifiez **aucun fichier** de votre copie : tous vos réglages se font dans l'outil, Supabase et Cloudflare.
C'est ce qui permet les mises à jour automatiques.

## 2. Créer la base de données (Supabase)

1. Créez un compte sur [supabase.com](https://supabase.com) (bouton *Start your project*, « Continue with GitHub » est le plus simple).
2. **New project** :
   - Name : `reservations` ; **Database Password** : cliquez *Generate a password* et **copiez-le** dans un endroit sûr ;
   - Region : **Europe (Paris ou Frankfurt)** — obligatoire pour des données personnelles ;
   - *Create new project*, puis patientez 2 minutes.
3. Notez trois informations (**Project Settings**) :
   - **General → Project ID** : une suite de lettres, par ex. `abcdefghijklmnop` ;
   - **API Keys → Publishable key** : commence par `sb_publishable_` (c'est la clé faite pour le navigateur ; **jamais** la clé *secret*) ;
   - l'adresse du projet : `https://<Project ID>.supabase.co`.
4. **Authentication → Sign In / Providers → Email** : décochez **Allow new users to sign up** → *Save*.
   (Les comptes sont créés depuis l'outil ; personne ne peut s'inscrire seul.)
5. Créez un **jeton d'accès** : en haut à droite, votre avatar → **Account preferences → Access Tokens → Generate new token**,
   nom `mise-a-jour`, puis **copiez-le** (il ne s'affiche qu'une fois).

> Vous utilisez déjà un autre outil libre (Ramadhan, Madrassa…) ? Créez quand même un **projet Supabase séparé** pour Cotisations :
> chaque outil garde ainsi ses données et ses comptes à part. L'offre gratuite permet deux projets actifs par compte ; au-delà,
> créez un second compte Supabase avec une autre adresse de la structure.

## 3. Régler GitHub (mise à jour automatique)

Dans **votre copie** du dépôt sur GitHub :

1. Onglet **Actions** → cliquez **I understand my workflows, go ahead and enable them**.
2. **Settings → Secrets and variables → Actions** :
   - onglet **Secrets** → *New repository secret*, deux fois :
     - `SUPABASE_ACCESS_TOKEN` = le jeton d'accès (étape 2.5) ;
     - `SUPABASE_DB_PASSWORD` = le mot de passe de la base (étape 2.2) ;
   - onglet **Variables** → *New repository variable* :
     - `SUPABASE_PROJECT_REF` = le Project ID (étape 2.3).
3. Onglet **Actions** → **Mise à jour automatique** → **Run workflow** → cochez **Tout redéployer** → *Run workflow*.
   Après 2 à 3 minutes, une coche verte ✓ : votre base est créée.
4. *Recommandé* : un **jeton GitHub** pour que les mises à jour qui touchent au fichier de mise à jour lui-même passent aussi.
   Avatar → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token** :
   nom `mise-a-jour`, expiration la plus longue, *Only select repositories* → votre `cotisations-libre`,
   permissions **Contents : Read and write** et **Workflows : Read and write** → *Generate*.
   Enregistrez-le comme secret `JETON_GITHUB` (même écran qu'au point 2).

## 4. Créer le site (Cloudflare Pages)

1. Créez un compte sur [dash.cloudflare.com](https://dash.cloudflare.com) avec l'e-mail de la structure.
2. **Workers & Pages → Create → Pages → Connect to Git** → autorisez GitHub → choisissez votre `cotisations-libre` → *Begin setup*.
3. Réglages de construction :
   - Project name : le nom de votre site, par ex. `reservations-masstructure` (adresse : `reservations-masstructure.pages.dev`) ;
   - Production branch : `main` ; Framework preset : **None** ;
   - **Build command** : `node outils/config.mjs` ; **Build output directory** : `/` ;
   - **Environment variables** (*Add variable*) :
     - `SUPABASE_URL` = `https://<Project ID>.supabase.co` ;
     - `SUPABASE_KEY` = la clé publiable `sb_publishable_…`.

## 5. Compte administrateur et réglages de la structure

1. Ouvrez **`https://<votre-site>.pages.dev`**. Tant qu'aucun compte n'existe, l'écran propose
   **Créer le compte administrateur** : nom, numéro de portable, mot de passe (8 caractères minimum). Cet écran disparaît ensuite.
2. Onglet **Structure** (visible seulement par l'administrateur) :

| Réglage | À quoi il sert |
|---|---|
| Nom, ville, contact, couleur, signature | affichés dans l'appli et sur les reçus |
| Rythme de l'année | **année civile** (période « 2026 », janvier → décembre) ou **scolaire** (« 2026-2027 », septembre → août) |
| Période en cours | celle affichée par défaut ; à changer au 1er janvier (ou en septembre) |
| Modes de paiement | la liste proposée à la saisie (Espèces, Chèque, Virement permanent, HelloAsso…) |
| Lien de paiement en ligne | votre page **HelloAsso** (ou autre) : ajoutée au message de relance |
| Message de relance | le texte envoyé, avec des variables : {prenom}, {periode}, {lien}, {retard} (mois manquants), {reste}… |

## 6. Les comptes et leurs droits

| Compte | Ce qu'il fait | Créé par |
|---|---|---|
| **Administrateur** | tout, plus l'onglet **Structure**, la création des comptes et la suppression d'un adhérent (sans versement) | lui-même, à l'installation |
| **Responsable** | adhérents (saisie, import et export Excel), versements, pointage des virements, relances, reçus simples ; change son propre mot de passe | l'administrateur, onglet **Responsables** |

Un versement ne se modifie pas et ne se supprime pas : une erreur s'**annule** avec un motif, et la ligne reste visible, barrée.
Chaque versement et chaque relance garde le nom du compte qui l'a saisi.

## 7. Importer ou saisir les adhérents

- **Import Excel** (onglet Adhérents → *Importer*) : une ligne par adhérent, première ligne = titres. Colonnes reconnues :
  **Nom** (obligatoire), Prénom, Téléphone, E-mail, Adresse, Code postal, Ville, **Montant mensuel** ou **Montant annuel**, Mode.
  Un montant mensuel crée un **engagement mensuel** pour la période affichée.
- **Saisie** : *＋ Adhérent*. L'**engagement** est facultatif : *mensuel* (ex. 35 € par mois), *annuel* (ex. 120 € par an) ou *libre*.
  Il ne sert qu'à repérer ce qui manque : **aucun montant n'est imposé**.
- Un adhérent qui ne cotise plus : passez-le **Inactif** (il n'est plus relancé ; son historique reste).

## 8. Chaque mois : pointage et versements

- **Pointage des virements** : choisissez le mois, le relevé de banque sous les yeux. Tous les virements attendus sont cochés :
  **décochez ceux qui ne sont pas arrivés**, puis *Enregistrer*. Les mois déjà enregistrés ne sont jamais doublés.
- **Espèces, chèque, carte** : fiche de l'adhérent → *＋ Versement* : montant, date, mode, **reçu par**, mois couvert
  (ou plusieurs mois d'un coup).
- **Reçu simple** : bouton *Reçu* sur chaque versement (impression ou PDF). Ce n'est **pas** un reçu fiscal.
- **Grille mensuelle** : une ligne par adhérent, une colonne par mois, comme un tableau Excel ; exportable.

## 9. Relances

L'onglet **Relances** liste ceux qui ont des **mois manquants** (engagement mensuel), un **montant non atteint** (annuel) ou **rien versé** (libre).
*Relancer un par un* ouvre le message pré-rempli dans **WhatsApp**, les **SMS** ou la **messagerie** de votre téléphone ou ordinateur :
**rien n'est envoyé sans vous**. *Relance suivante* enchaîne. Pour un appel ou un courrier, cliquez *Noter*.
Chaque relance est datée et visible sur la fiche.

## 10. Protection des données

- La liste des adhérents d'une association cultuelle révèle une conviction religieuse : un compte et un mot de passe **personnels**
  par responsable, et retirez les comptes des personnes qui ne participent plus.
- Aucun champ sur la pratique religieuse. Ne notez que ce qui sert à la cotisation.
- Inscrivez ce traitement à votre registre (finalité : gestion des adhésions et cotisations ; durée : adhésion + 2 ans,
  versements : 6 ans pour la comptabilité).

## 11. Mises à jour, suggestions et dépannage

- **Mises à jour automatiques** : chaque nuit, votre copie récupère la dernière version, vérifie la base (tests), la met à jour,
  et Cloudflare republie le site. Vous n'avez rien à faire. Suivi : onglet **Actions** de votre dépôt.
- **Une idée, un bug ?** Bouton **Idée / bug** en haut de l'appli : le message part aux auteurs de l'outil,
  avec le nom de votre structure mais **sans le nom de la personne**.
- **Logiciel de bureau** : le logiciel libre « Coffre » (Windows et Mac) peut garder une copie chiffrée de vos données chaque jour
  et afficher leur tableau de bord sans Internet.
- **Dépannage**
  - *La mise à jour échoue avec « modifications qui ne viennent pas du dépôt d'origine »* : un fichier de votre copie a été modifié.
    Sur GitHub, page de votre copie → **Sync fork → Discard commits**, puis relancez la mise à jour.
  - *Le site reste en mode démonstration* : vérifiez les variables `SUPABASE_URL` et `SUPABASE_KEY` dans Cloudflare
    (Settings → Variables and Secrets), puis **Deployments → Retry deployment**.
  - *Mot de passe oublié* : l'administrateur le change dans l'onglet **Responsables**.

## 12. Licence

GNU **AGPL v3** : vous pouvez utiliser, copier et modifier l'outil librement. Si vous le modifiez et le mettez en ligne,
vous devez publier vos modifications sous la même licence.

## 13. Annexe : faire toute l'installation avec Claude

Plutôt que de suivre ce guide à la main, vous pouvez le confier à **Claude**, l'assistant d'Anthropic. Avec **Claude Code** sur l'ordinateur
et l'extension **Claude in Chrome**, il ouvre lui-même les sites (GitHub, Supabase, Cloudflare), fait les réglages,
et **prépare le fichier Excel des adhérents à partir de vos fichiers existants**. Vous restez à côté pour les mots de passe,
les codes et les validations.

### Ce que ça coûte

- **Abonnement Claude Pro :** 20 $ par mois en paiement mensuel (17 $ par mois en paiement annuel), prix affiché en euros, taxes comprises, au moment de payer. Claude Code est inclus.
- **Résiliable à tout moment :** sur claude.ai, **Paramètres → Facturation → Annuler**. L'abonnement reste actif jusqu'à la fin du mois payé, puis s'arrête. Annulez au moins 24 h avant la date de renouvellement.
- **Un mois suffit** : vous pouvez souscrire, installer, puis résilier aussitôt.

### Préparer l'ordinateur (une seule fois, 15 minutes)

1. **Créez le compte Claude** sur [claude.ai](https://claude.ai) avec l'adresse e-mail de la structure, puis souscrivez **Pro**.
2. **Installez Claude Code.**
   - **Windows :** ouvrez **PowerShell** et collez : `irm https://claude.ai/install.ps1 | iex`
   - **Mac :** ouvrez le **Terminal** et collez : `curl -fsSL https://claude.ai/install.sh | bash`
   - *Plus simple :* l'application **Claude pour ordinateur** ([claude.com/download](https://claude.com/download)) contient Claude Code (onglet **Code**).
3. **Installez l'extension Claude in Chrome** (Chrome Web Store, cherchez « Claude ») et connectez-la avec **le même compte**.
4. **Préparez un dossier** `Installation_Cotisations` sur le bureau avec vos fichiers actuels (listes d'adhérents et suivi des cotisations en Excel, Word, PDF
   ou photos) et un fichier texte : nom de la structure, ville, contact, rythme de l'année, modes de paiement, lien HelloAsso.
5. **Dans Chrome, connectez-vous** à la boîte e-mail de la structure (Claude ne saisit jamais de mot de passe).
6. **Lancez Claude dans ce dossier :** `cd "$HOME\Desktop\Installation_Cotisations"` (Mac : `cd ~/Desktop/Installation_Cotisations`),
   puis `claude --chrome`. La première fois, tapez `/login`.

### Le prompt à coller

```text
Tu vas installer pour notre structure l'outil libre Cotisations, en suivant le guide officiel :
https://github.com/waqf-dev/cotisations-libre/blob/main/docs/INSTALLER.md
Lis-le en entier avant de commencer, et suis-le étape par étape, dans l'ordre.

Notre structure : [nom], à [ville]. E-mail de la structure (déjà ouvert dans Chrome) : [adresse e-mail].
Nom court du site souhaité : [cotisations-mastructure]. Rythme : [année civile ou scolaire]. Lien HelloAsso : [lien ou aucun].
Administrateur : [prénom, nom, numéro de portable].

Ce que j'attends :
1. Dans Chrome, crée et règle GitHub (copie du dépôt), Supabase (base, région Europe), la mise à jour automatique,
   puis Cloudflare Pages (site).
2. À chaque fois qu'il faut un mot de passe, un code reçu par e-mail ou SMS, une double authentification,
   l'acceptation de conditions ou un paiement, arrête-toi et demande-moi de le faire moi-même.
   Range chaque clé et chaque secret directement dans le service concerné (Supabase, GitHub, Cloudflare) ;
   ne les écris jamais dans un fichier ni dans la conversation.
3. Quand le site est en ligne, laisse-moi créer le compte administrateur, puis règle l'onglet Structure.
4. Lis les fichiers du dossier courant et prépare un fichier Excel d'import des adhérents avec les colonnes du § 7 du guide
   (Nom, Prénom, Téléphone, E-mail, Adresse, Code postal, Ville, Montant mensuel ou Montant annuel, Mode). Signale-moi doublons et informations manquantes, et attends mon accord avant d'importer.
5. Vérifie que tout fonctionne (adhérent de test, versement de test, pointage de test), puis supprime les données de test.
6. Termine par un récapitulatif : adresses des pages, comptes créés, et ce que je dois encore faire moi-même.
Réponds-moi en français, avec des phrases simples.
```

### Ce que vous faites vous-même

- créer les **mots de passe** et saisir les **codes** (e-mail, SMS, double authentification) ;
- **accepter les conditions** des services ;
- **vérifier le fichier Excel** avant l'import : Claude peut se tromper sur une écriture manuscrite ou une photo floue.

### Protection des données

- Pendant l'installation, Claude lit vos listes : ces données passent par les serveurs d'Anthropic, le temps du traitement.
  Dans **claude.ai → Paramètres → Confidentialité**, désactivez l'utilisation de vos conversations pour améliorer les modèles.
- Une fois l'import fait, supprimez la conversation et le dossier `Installation_Cotisations`.
