# Comptabilité de l'église – première version (exercice 2027)

Appli web statique (HTML et JavaScript, sans serveur ni base payante) qui tient la
comptabilité de l'église selon le cahier des charges : billetage par coupure, contrôle
et procès-verbal à signer, dépenses du dimanche, charges de fonctionnement, soutiens de
fin de mois, caisse et banque, salaires des pasteurs, dons et legs avec registre des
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
| `js/config.js` | Adresse du script Google et nom de l'église |
| `apps-script/Code.gs` | Script à coller dans le Google Sheets |
| `tests/test-compta.js` | Tests du moteur comptable |

## 1. Essayer tout de suite, sans rien installer

Double-cliquez sur `index.html`. Tant que `js/config.js` ne contient pas d'adresse de
script, l'appli est en **mode essai** : tout reste dans le navigateur de cet ordinateur.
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
6. Copiez l'adresse de l'application Web (elle finit par `/exec`) et collez-la dans `js/config.js` :

```js
window.CONFIG = { urlScript: "https://script.google.com/macros/s/…/exec", nomEglise: "Nom de l'église" };
```

7. Ouvrez l'appli, écran **Accès**, entrez la clé de saisie (ou de lecture sur les autres appareils).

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

## 4. Utilisation

1. **Ouverture** : nom, exercice 2027, taux de quote-part (12 %), arrondi, liste des soutiens de fin de mois, liste des pasteurs salariés, taux CNPS ; puis soldes de caisse, banque et épargne au 31 décembre 2026.
2. **Billetage** chaque dimanche après le comptage collectif ; les offrandes des cultes en semaine se saisissent avec le type « Culte en semaine », sans quote-part.
3. **Contrôle et PV** : recomptage coupure par coupure, écart affiché, puis impression du procès-verbal à signer (choisir « Enregistrer en PDF » dans la fenêtre d'impression pour un PDF).
4. **Dépenses** : du dimanche, de fonctionnement, ou soutiens de fin de mois (liste cochée).
5. **Caisse et banque** : versements à la banque, retraits, frais, épargne, paiements CNPS et ITS.
6. **Salaires** : un salaire par pasteur et par mois ; l'ITS vient du bulletin de paie ; l'appli calcule les parts CNPS et suit ce qui reste dû.
7. **Dons et legs** : en argent ou en nature (à leur valeur) ; impression du registre des donateurs, à recopier dans le registre papier coté et paraphé.
8. **Journal** : aucune écriture n'est modifiée ni supprimée ; une erreur se corrige par « Annuler l'opération », qui passe l'écriture inverse avec un motif.
9. **États annuels** : à faire valider par le responsable comptable avant tout dépôt.

Sauvegarde : écran Journal > « Télécharger une sauvegarde complète », une fois par mois,
en plus de l'historique des versions de Google Sheets.

## Points à faire vérifier par le comptable

- Les numéros marqués `a_confirmer` dans `js/plan-comptes.js`.
- La règle d'arrondi de la quote-part : en 2026, 33 des 55 dimanches vérifiés correspondent à « 12 % arrondi à la centaine supérieure » ; les autres ont été arrondis à la main. Le paramètre se change dans l'écran Ouverture.
- Les taux CNPS (taux 2025 repris du CLEISS) et la présentation des états financiers SYCEBNL.
- Les salaires des pasteurs ne sont pas déclarés à la CNPS ni aux impôts : l'appli suit les montants dus mais ne déclare rien.

## Tests

```powershell
node tests/test-compta.js
```
