# Cotisations libre

Outil web libre et gratuit pour les associations et mosquées : **suivi des adhérents et de leurs cotisations**, avec **relances**.

- **Adhérents** : fiche (nom, téléphone, e-mail, adresse), import et export Excel, actifs / inactifs.
- **Engagements facultatifs** : mensuel (ex. 35 € par mois par virement permanent), annuel, ou libre. **Aucun montant imposé.**
- **Versements** : montant, mode, date, **reçu par qui**, mois couvert ; jamais modifiés ni effacés (annulation motivée, trace gardée) ; reçu simple imprimable.
- **Pointage mensuel des virements** : le relevé de banque sous les yeux, tout est coché, on décoche les manquants, on enregistre.
- **Tableau de saisie** : noms en colonne A, mois en ligne 1 ; un clic par case : croix (espèces), VM (virement mensuel), V (virement), C (chèque).
- **Grille mensuelle** : une ligne par adhérent, une colonne par mois, avec les montants.
- **Relances** une par une (WhatsApp, SMS, e-mail, appel, courrier) avec un message réglable et le **lien HelloAsso** ; historique daté.
- **Marque blanche** : nom, couleur, période (année civile ou scolaire), modes de paiement ; bouton **Idée / bug** vers les auteurs.
- **Vos données restent chez vous** : votre propre base Supabase (région Europe), votre propre site Cloudflare Pages.
- **Logiciel de bureau « Coffre »** (Windows, Mac) : copie chiffrée quotidienne et tableau de bord hors ligne.

## Installer

Suivez **[docs/INSTALLER.md](docs/INSTALLER.md)** : environ 1 heure, sans connaissances techniques,
avec les offres gratuites de GitHub, Supabase et Cloudflare. Mises à jour automatiques chaque nuit.

Fiche des responsables : `docs/VADEMECUM_RESPONSABLES.md`.

## Essayer sans rien installer

Ouvrez `index.html` dans un navigateur : sans configuration, l'outil démarre en **mode démonstration** (données fictives gardées
dans ce navigateur, connexion libre).

## Développement

- `supabase/migrations/` : la base (tables, règles d'accès, contrôles), appliquée dans l'ordre ;
- `npm install && npm run test:sql` : tests de la base et des droits (PGlite, sans Supabase) ;
- `calcul.js` : état des cotisations (mois manquants, reste attendu), aussi utilisé par le logiciel de bureau ;
- `outils/config.mjs` : commande de construction Cloudflare (écrit `config.js` à partir des variables).

## Mis à disposition gratuitement

Si l'outil vous rend service, vous pouvez, si vous le souhaitez, faire un don : il est versé directement à une mosquée, sans intermédiaire :
https://www.helloasso.com/associations/association-cultuelle-musulmane-vendomoise/formulaires/8

Licence **GNU AGPL v3**.
