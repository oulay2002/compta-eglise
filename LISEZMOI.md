# Comptabilité de l'église – première version (exercice 2027)

Appli web statique (HTML et JavaScript, sans serveur ni base payante) qui tient la
comptabilité de l'église selon le cahier des charges : billetage par coupure, contrôle
et procès-verbal à signer, dépenses du dimanche, charges de fonctionnement, soutiens de
fin de mois, caisse et banque, salaires des salariés (pasteurs et autres), dons et legs avec registre des
donateurs, journal, et états annuels (compte de résultat, bilan, flux de trésorerie,
état des ressources et dépenses).

Les données vont dans un seul Google Sheets de l'église, par un petit script Google.
Une seule personne saisit (clé de saisie) ; l'équipe consulte (clé de lecture).

## Contenu du dossier

| Fichier | Rôle |
| --- | --- |
| `index.html` | La page de l'appli |
| `js/plan-comptes.js` | Plan de comptes, catégories, coupures et taux : **le fichier que le comptable relit et corrige** |
| `js/compta.js` | Moteur comptable (écritures, soldes, états) |
| `js/stockage.js` | Lecture et envoi vers Google Sheets, file d'attente hors connexion |
| `js/app.js` | Les écrans |
| `js/config.js` | Nom affiché de l'appli (commun à toutes les églises) |
| `apps-script/Code.gs` | Script à coller dans le Google Sheets |
| `manifest.webmanifest`, `sw.js`, `icons/` | Installation sur téléphone ou ordinateur et fonctionnement hors connexion |
| `tests/test-compta.js` | Tests du moteur comptable |
| `tests/test-file-attente.js` | Tests de la file d'attente hors connexion |
| `tests/test-classeurs-separes.js` | Tests : essais et classeurs tenus à part |
| `tests/test-code-google.js` | Tests du script Google avec un faux classeur, dans plusieurs fuseaux horaires |

## 1. Essayer tout de suite, sans rien installer

Ouvrez l'appli. Tant qu'aucune adresse de script n'est entrée dans l'écran **Accès**,
l'appli est en **mode essai** : tout reste dans le navigateur de cet appareil.
Utile pour tester, pas pour la vraie comptabilité.

## 2. Créer le classeur Google de l'église

À faire avec un compte Google **de l'église**, pas un compte personnel.

1. Créez un Google Sheets vide nommé « Comptabilité église 2027 ».
2. Menu **Extensions > Apps Script**. Effacez le contenu et collez tout le fichier `apps-script/Code.gs`. Enregistrez.
3. **Paramètres du projet** (roue dentée) > **Propriétés du script** > ajoutez :
   - `CLE_SAISIE` : une phrase longue et secrète, donnée seulement à la personne qui saisit ;
   - `CLE_LECTURE` : une autre phrase, donnée aux membres de l'équipe qui consultent.
4. Revenez à l'éditeur, choisissez la fonction `installer` et cliquez **Exécuter**. Google demande l'autorisation : acceptez avec le compte de l'église. Les feuilles Ecritures et Operations sont créées et protégées.
5. **Déployer > Nouveau déploiement** > type **Application Web** :
   - Exécuter en tant que : **Moi** (le compte de l'église) ;
   - Qui a accès : **Tout le monde** (l'appli doit pouvoir appeler le script ; les clés protègent les données).
6. Copiez l'adresse de l'application Web. Elle a la forme
   `https://script.google.com/macros/s/…/exec` ; l'appli refuse toute autre forme.
   Ne la collez pas dans le code : chaque église garde la sienne.
7. Sur **chaque appareil** (celui de la personne qui saisit, puis ceux de l'équipe),
   ouvrez l'appli, écran **Accès**, et entrez une seule fois :
   - le nom de l'église (il est imprimé sur le procès-verbal, le registre et les états) ;
   - l'adresse copiée à l'étape 6 ;
   - la clé de saisie (personne qui saisit) ou la clé de lecture (équipe).

   Puis **Enregistrer sur cet appareil**. L'appli relit le classeur et dit si la clé est acceptée.

### Mettre à jour le script (quand une nouvelle version de `Code.gs` est fournie)

1. Dans le Google Sheets : **Extensions > Apps Script**, effacez l'ancien code, collez le nouveau `Code.gs`, enregistrez.
2. Choisissez la fonction `installer` et cliquez **Exécuter** (sans danger : rien n'est effacé ; Google peut redemander l'autorisation).
3. **Déployer > Gérer les déploiements** > crayon (Modifier) > Version : **Nouvelle version** > **Déployer**.
   L'adresse `/exec` reste la même : rien à changer dans l'appli.

Une autre église qui veut l'appli fait les étapes 1 à 7 avec son propre classeur :
la même adresse de l'appli sert à toutes, chacune avec son classeur et ses clés.

Ne partagez jamais le classeur en « Toute personne disposant du lien ». Les clés ne doivent
pas être écrites dans le code ni envoyées dans un groupe WhatsApp.

## 3. Mettre l'appli en ligne sur GitHub Pages

Le code est sur GitHub dans le dépôt `oulay2002/compta-eglise`, créé **privé**.
Sur un compte GitHub gratuit, GitHub Pages ne publie qu'un dépôt **public** : le code
devient visible de tous, mais il ne contient aucune donnée de l'église ni aucune clé.

1. Sur github.com, ouvrez le dépôt `compta-eglise` > **Settings** > **General**, tout en bas
   **Danger Zone** > **Change visibility** > **Public**, puis confirmez.
2. Toujours dans **Settings**, ouvrez **Pages** > **Source : Deploy from a branch** >
   branche **main**, dossier **/ (root)** > **Save**.
3. Quelques minutes plus tard, l'adresse apparaît en haut de la page Pages :
   `https://oulay2002.github.io/compta-eglise/`.

Pour mettre à jour l'appli depuis votre PC Windows plus tard (PowerShell, une commande à la fois) :

```powershell
git clone https://github.com/oulay2002/compta-eglise.git
```
```powershell
cd compta-eglise
```
Modifiez les fichiers (par exemple `js/config.js` ou `js/plan-comptes.js`), puis :
```powershell
git add .
```
```powershell
git commit -m "Mise à jour"
```
```powershell
git push
```

**À chaque mise à jour publiée**, augmentez aussi la version en haut de `sw.js`
(par exemple `2027.01.1` devient `2027.01.2`). Les téléphones où l'appli est installée
affichent alors « Nouvelle version de l'appli disponible » ; un appui sur
« Mettre à jour » charge la nouvelle version et efface l'ancienne copie.
Même si on oublie, l'appli en ligne charge toujours la dernière version : la copie
gardée sur le téléphone ne sert que sans connexion.

## 3 bis. Installer l'appli sur le téléphone ou l'ordinateur

- **Android (Chrome)** : ouvrir l'adresse de l'appli, menu ⋮ > « Installer l'application »
  (ou « Ajouter à l'écran d'accueil »).
- **iPhone (Safari)** : bouton Partager > « Sur l'écran d'accueil ».
- **Ordinateur (Chrome ou Edge)** : icône d'installation à droite de la barre d'adresse.

Sans connexion, l'appli s'ouvre quand même. Les soldes affichés sont alors marqués
« Hors connexion : chiffres du … , peut-être pas à jour ». Une saisie faite hors
connexion est gardée sur l'appareil et envoyée au classeur au retour du réseau,
une seule fois (le script ignore une saisie déjà reçue). Ne videz pas les données
du navigateur tant que le bandeau signale des saisies gardées sur l'appareil.

Les saisies faites en mode essai, et celles de chaque classeur, restent à part :
après un branchement ou un changement d'adresse dans l'écran « Accès », elles ne partent
jamais vers un autre classeur et ne se mélangent pas à ses chiffres. Une saisie pas encore
envoyée reste gardée pour son propre classeur. L'écran « Accès » signale les essais et
propose de les effacer.

## 4. Utilisation

1. **Paramètres** : nom de l'église, exercice 2027, taux de quote-part (12 %), arrondi, liste des soutiens de fin de mois, liste des salariés de l'église (pasteurs et autres, avec leur fonction), taux CNPS. En bas du même écran, **Logo de l'église** : choisissez une image ; elle s'affiche en haut de l'appli et sur le procès-verbal. Le logo reste sur l'appareil (ni classeur, ni dépôt) : à choisir sur chaque téléphone ou ordinateur.
   Puis **Ouverture** : soldes de caisse, banque et épargne au 31 décembre 2026.
2. **Billetage** chaque dimanche après le comptage collectif ; les offrandes des cultes en semaine se saisissent avec le type « Culte en semaine », sans quote-part.
3. **Contrôle et PV** : recomptage coupure par coupure, écart affiché, puis impression du procès-verbal à signer (choisir « Enregistrer en PDF » dans la fenêtre d'impression pour un PDF).
4. **Dépenses** : du dimanche, de fonctionnement, ou soutiens de fin de mois (liste cochée).
5. **Caisse et banque** : versements à la banque, retraits, frais, épargne, paiements CNPS et ITS.
6. **Salaires** : un salaire par salarié et par mois ; l'ITS vient du bulletin de paie ; l'appli calcule les parts CNPS et suit ce qui reste dû.
7. **Dons et legs** : en argent ou en nature (à leur valeur) ; impression du registre des donateurs, à recopier dans le registre papier coté et paraphé.
8. **Journal** : aucune écriture n'est modifiée ni supprimée ; une erreur se corrige par « Annuler l'opération », qui passe l'écriture inverse avec un motif.
9. **États annuels** : à faire valider par un comptable avant tout dépôt.

Sauvegarde : écran Journal > « Télécharger une sauvegarde complète », une fois par mois,
en plus de l'historique des versions de Google Sheets.

## Points à faire vérifier par le comptable

- Les numéros marqués `a_confirmer` dans `js/plan-comptes.js`.
- La règle d'arrondi de la quote-part : en 2026, 33 des 55 dimanches vérifiés correspondent à « 12 % arrondi à la centaine supérieure » ; les autres ont été arrondis à la main. Le paramètre se change dans l'écran Paramètres.
- Les taux CNPS (taux 2025 repris du CLEISS) et la présentation des états financiers SYCEBNL.
- Déclarations CNPS et impôts : l'appli suit les montants dus mais ne déclare rien ; les déclarations restent à faire par l'église.

## Tests

```powershell
node tests/test-compta.js
```
```powershell
node tests/test-file-attente.js
```
```powershell
node tests/test-classeurs-separes.js
```
```powershell
node tests/test-code-google.js
```


## Compte à part (facultatif)

Dans Paramètres, « Nom du compte à part » (par exemple « Microfinance ») fait apparaître un compte de trésorerie de plus : son solde à l'accueil et dans Caisse et banque, son solde de départ dans Ouverture, les mouvements « Mise de côté » et « Retour vers la caisse », et le choix « Payé par » dans Dépenses. Ces mouvements sont des virements internes : ni dépense, ni quote-part. Il ne contient que l'argent de l'église. Laisser le nom vide si l'église n'en a pas besoin. Numéros 5381 (compte à part) et 625P (assurance des pasteurs) à confirmer par un comptable.

Le compte à part peut avoir des **poches** (Paramètres, une ligne par poche, « + Ajouter une ligne ») : chaque mise de côté, retour vers la caisse ou dépense payée par ce compte se range dans une poche ; l'accueil montre le solde de chaque poche, dont la somme égale toujours le solde du compte. Une dépense qui dépasse sa poche est refusée, même si le compte a assez au total.

## Assurances des pasteurs et salariés (facultatif)

Dans Paramètres : la liste des assurances (nom, montant par personne, durée que ce montant couvre), puis des cases à cocher sur la ligne de chaque salarié. Au paiement (catégorie « Assurance des pasteurs et salariés »), l'appli calcule le montant d'un trimestre, d'un semestre ou d'une année et dit si l'argent disponible suffit ; le montant reste modifiable et doit être vérifié avec l'avis de l'assureur. Rien n'est prérempli dans l'appli commune. Numéros 5381, 625P, 6526, 624V et 6388 à confirmer par un comptable.

## Salaires : tous les salariés en une fois

- L'écran **Salaires** affiche tous les salariés de Paramètres, chacun avec son salaire brut, l'ITS retenu, « Payé par » (banque ou caisse) et le **montant réellement remis**. On décoche une personne qu'on ne paie pas ce mois-ci, puis on valide une seule fois. Chaque salaire devient une opération à part dans le Journal (annulable seule).
- Une personne déjà payée pour le mois est signalée « Déjà payé » et décochée ; la recocher demande un deuxième appui.
- Si la caisse ou la banque ne suffit pas, rien n'est enregistré.
- **Montant réellement remis** : prérempli avec le net calculé. La caisse ou la banque baisse de ce montant ; l'ITS et les cotisations CNPS restent dus en entier. Remis inférieur au net : le reste est noté dû au salarié (compte 422, payé ensuite dans Caisse et banque). Remis supérieur au net : le surplus est noté en charge de l'église (compte 6618, **à confirmer** par un fiscaliste : charge ou avance à récupérer). Si l'avance est retenue, une seule écriture de correction pour le total suffit ; les salaires n'ont pas à être ressaisis.
- **Soumis aux retenues** (case sur chaque salarié dans Paramètres, cochée par défaut) : décochée, ni ITS ni CNPS ne sont calculés et le coût est le salaire versé. Les États annuels affichent alors le total de ces salaires « sans retenues calculées » : cela ne veut pas dire qu'aucune cotisation n'est due. Recocher plus tard ne change pas les mois déjà payés.
- Dettes visibles au bilan : « Salaires restant dus aux salariés » (422), « Cotisations CNPS à payer » (431), « Impôt sur salaires (ITS) à payer » (447). Elles baissent avec les mouvements de paiement de Caisse et banque.

## Clés : qui voit les salaires (script 2027.01.15)

- **Clé de saisie** (gestionnaire principal) : reçoit tout, salaires compris.
- **Clé de lecture** (équipe qui consulte) et **clé adjoint** (facultative, propriété `CLE_ADJOINT` du script) : le script ne leur envoie ni les salaires, ni les cotisations et l'ITS, ni les soutiens de fin de mois, ni les listes de personnes de Paramètres (salariés, soutiens, assurances par personne, case « Soumis aux retenues »). Ces opérations leur arrivent regroupées par jour, sans noms : les soldes de caisse et de banque, le résultat et le total des dettes restent justes. Les États le disent.
- Ce qu'on ne peut pas éviter : quelqu'un qui voit le solde de caisse ou de banque avant et après un paiement de salaires peut en déduire le total payé ce jour-là, sans les noms.
- La clé adjoint saisit billetages, dépenses du dimanche et de fonctionnement, mouvements (hors CNPS, ITS et restes de salaires) et dons. Elle ne peut ni enregistrer les Paramètres ni les soldes de départ, ni annuler ce qu'elle ne voit pas : le script le refuse. Une saisie refusée reste gardée sur l'appareil et repart avec la clé de saisie.
- Changer de clé sur un appareil efface la copie du classeur qu'il gardait (les saisies pas encore envoyées restent).
- Le tri est fait par le script. Une personne à qui la **feuille Google elle-même** est partagée voit tout : vérifiez le bouton « Partager » de la feuille.

## Grand livre et balance (2027.01.16)

- Écran **Grand livre et balance** : tirés des écritures du journal (partie double), pour la période choisie (l'exercice par défaut). Imprimables et exportables en CSV comme le journal.
- **Balance générale** : pour chaque compte, solde à l'ouverture (débit, crédit), mouvements de la période (débit, crédit), solde à la date de fin (débit, crédit), comme le demande l'Acte uniforme OHADA relatif au droit comptable (AUDCIF), article 19. Les totaux débit et crédit sont égaux dans chaque paire de colonnes ; l'écran le vérifie.
- **Grand livre** : compte par compte, le solde à l'ouverture, chaque mouvement avec sa contrepartie, le solde progressif et les totaux de la période. Une opération annulée y figure avec sa contre-passation.
- Les charges et produits (classes 6 et 7) d'un exercice précédent arrivent soldés dans le compte 13 à l'ouverture de l'exercice suivant.
- Clé adjoint : ni écran Salaires ni écran Paramètres. Clés de lecture et adjoint (avec le script trié) : les salaires sont regroupés dans les comptes 6619 et 4719, sans noms.

## Écriture libre (2027.01.17)

- Dans l'écran **Journal**, avec la clé de saisie seulement : « Passer une écriture libre (comptes au choix) ». Plusieurs lignes, chacune un compte avec un montant au débit ou au crédit ; total des débits = total des crédits, sinon rien n'est enregistré. Même compte des deux côtés, montant nul ou négatif, compte inconnu : refusés. La caisse ou la banque ne peuvent pas passer en négatif.
- L'écriture va au journal, au grand livre, à la balance, au compte de résultat et au bilan, et s'annule par contre-passation comme les autres.
- **Modèles** de fin d'exercice : charge à payer (408), son paiement, charge constatée d'avance (476), produit constaté d'avance (477), reclassement. Chaque modèle explique le débit et le crédit choisis. Comptes 408, 476, 477 : plan SYSCOHADA révisé, classe 4. Pas de modèle d'amortissement (registre des immobilisations à faire d'abord).
- Le script (version du dossier des clés) refuse l'écriture libre à la clé adjoint. Une écriture libre sur un compte de salaires, de cotisations ou de soutiens reste cachée aux clés de lecture et adjoint.

## Mode sans Internet (2027.01.18)

Pour une église qui n'a pas Internet au quotidien. Internet n'est nécessaire qu'une fois, pour ouvrir l'appli et l'installer sur l'écran d'accueil.

- Écran **Accès** > « Tenir la comptabilité sans Internet sur cet appareil ». La vraie comptabilité est gardée sur cet appareil seul, sans classeur Google. Elle est rangée à part : les saisies du mode essai ne sont pas reprises, et « Effacer les essais » n'y touche pas.
- **Sauvegarde** (écran Accès, ou Journal) : un fichier `.json` à copier sur un autre appareil (téléphone d'un membre de l'équipe, ordinateur, clé USB, Bluetooth ou partage à proximité). Il contient les noms des personnes payées et les montants des salaires : à garder en lieu sûr. L'appli rappelle de refaire une sauvegarde quand la dernière date de plus de 7 jours et que des saisies ont suivi.
- **Recharger une sauvegarde** (écran Accès, mode sans Internet) : le fichier est contrôlé avant toute écriture ; un fichier abîmé ou étranger est refusé sans rien écrire. Un résumé est montré, puis une confirmation est demandée. Rien n'est remplacé : seules les opérations absentes de l'appareil sont ajoutées, donc recharger deux fois le même fichier n'ajoute rien.
- **Protection** : l'appli demande au navigateur de ne pas effacer ses données quand l'appareil manque de place ; le navigateur peut refuser, et vider les données de Chrome efface tout. La sauvegarde copiée ailleurs reste la seule vraie protection.
- **Quitter le mode sans Internet** n'efface rien : les données restent sur l'appareil et reviennent si l'on choisit de nouveau ce mode.
- Passer plus tard à un classeur Google : pas encore prévu. Les données tenues sans Internet ne partent pas vers un classeur branché ensuite.

## Numéro de version (2027.01.19)

Le numéro de la version chargée sur l'appareil s'affiche tout en bas de chaque écran (« Version de l'appli : … »), pas à l'impression. Il vient du code réellement chargé : un appareil resté sur une ancienne copie montre l'ancien numéro (les copies d'avant 2027.01.19 n'en montrent aucun). Après « Mettre à jour », le nouveau numéro apparaît.
