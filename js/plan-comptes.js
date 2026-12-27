/*
 * PLAN DE COMPTES ET CATÉGORIES – à faire relire par un comptable.
 * C'est le seul fichier à modifier pour changer un numéro de compte, un libellé
 * ou une catégorie. Les numéros marqués "guide" viennent du guide d'application
 * SYCEBNL (OHADA), "syscohada" du plan SYSCOHADA révisé ; les autres sont marqués "a_confirmer".
 *
 * Classe des comptes : 1 fonds et dettes à long terme, 2 immobilisations,
 * 4 tiers, 5 trésorerie, 6 emplois (charges), 7 ressources (produits),
 * 9 contributions volontaires en nature (hors bilan).
 */
(function (root) {
  var PLAN = {
    comptes: {
      // Fonds et résultat
      "12":    { libelle: "Report à nouveau (fonds de l'église)", statut: "a_confirmer" },
      "13":    { libelle: "Résultat net de l'exercice", statut: "a_confirmer" },
      "167":   { libelle: "Fonds provenant des dons et legs d'immobilisations", statut: "guide" },
      // Immobilisations
      "22":    { libelle: "Terrains", statut: "a_confirmer" },
      "2327":  { libelle: "Édifices religieux", statut: "guide" },
      "245":   { libelle: "Matériel de transport", statut: "a_confirmer" },
      "244":   { libelle: "Matériel et mobilier", statut: "a_confirmer" },
      // Tiers
      "422":   { libelle: "Salaires restant dus aux salariés", statut: "a_confirmer" },
      "431":   { libelle: "Cotisations CNPS à payer", statut: "a_confirmer" },
      "447":   { libelle: "Impôt sur salaires (ITS) à payer", statut: "a_confirmer" },
      "401":   { libelle: "Fournisseurs", statut: "a_confirmer" },
      "408":   { libelle: "Fournisseurs, factures non parvenues (charges à payer)", statut: "a_confirmer" },
      "471":   { libelle: "Compte d'attente (à régulariser)", statut: "a_confirmer" },
      "476":   { libelle: "Charges constatées d'avance", statut: "a_confirmer" },
      "477":   { libelle: "Produits constatés d'avance", statut: "a_confirmer" },
      "4719":  { libelle: "Salaires, cotisations et ITS restant dus (détail non affiché avec cette clé)", statut: "interne" },
      // Trésorerie
      "5211":  { libelle: "Banque", statut: "guide" },
      "521E":  { libelle: "Banque, compte d'épargne", statut: "a_confirmer" },
      // Compte à part : argent mis de côté (par exemple dans une microfinance pour payer des assurances).
      // Son nom affiché se règle dans Paramètres ; numéro à confirmer par un comptable.
      "5381":  { libelle: "Compte à part (fonds mis de côté)", statut: "a_confirmer" },
      "571":   { libelle: "Caisse", statut: "guide" },
      // Emplois
      "6050":  { libelle: "Autres achats (culte : vin, piles…)", statut: "guide" },
      "6055":  { libelle: "Fournitures de bureau", statut: "guide" },
      "6051":  { libelle: "Fournitures non stockables – eau", statut: "syscohada" },
      "6052":  { libelle: "Fournitures non stockables – électricité", statut: "syscohada" },
      "605E":  { libelle: "Électricité et eau (ancien compte de l'appli)", statut: "a_confirmer" },
      "6056":  { libelle: "Achats de petit matériel et outillage", statut: "syscohada" },
      "6181":  { libelle: "Voyages et déplacements", statut: "guide" },
      "622":   { libelle: "Locations et charges locatives", statut: "syscohada" },
      "627":   { libelle: "Publicité, publications, relations publiques", statut: "syscohada" },
      "628":   { libelle: "Frais de télécommunications", statut: "syscohada" },
      "633":   { libelle: "Frais de formation", statut: "syscohada" },
      "6384":  { libelle: "Missions", statut: "guide" },
      "624":   { libelle: "Entretien et réparations", statut: "a_confirmer" },
      "625":   { libelle: "Primes d'assurance", statut: "a_confirmer" },
      "625P":  { libelle: "Primes d'assurance des pasteurs et salariés", statut: "a_confirmer" },
      "631":   { libelle: "Frais bancaires", statut: "a_confirmer" },
      "638":   { libelle: "Activités des groupes (chorale…)", statut: "a_confirmer" },
      "6383":  { libelle: "Réceptions", statut: "guide" },
      "652":   { libelle: "Subventions et soutiens versés", statut: "guide" },
      "6521":  { libelle: "Quote-part versée au bureau national", statut: "a_confirmer" },
      "6522":  { libelle: "Soutien aux épouses de pasteurs", statut: "a_confirmer" },
      "6523":  { libelle: "Soutien aux étudiants pasteurs en formation", statut: "a_confirmer" },
      "6524":  { libelle: "Aides sociales aux fidèles", statut: "a_confirmer" },
      "6525":  { libelle: "Soutiens alloués aux départements de l'église", statut: "a_confirmer" },
      "6526":  { libelle: "Soutien à la télévision de l'Église", statut: "a_confirmer" },
      "624V":  { libelle: "Entretien du véhicule", statut: "a_confirmer" },
      "6388":  { libelle: "Enlèvement des ordures", statut: "a_confirmer" },
      "658":   { libelle: "Autres charges de fonctionnement", statut: "a_confirmer" },
      "6611":  { libelle: "Rémunérations des salariés (pasteurs et autres)", statut: "guide" },
      "664":   { libelle: "Charges sociales (part de l'église)", statut: "guide" },
      "6619":  { libelle: "Salaires, cotisations et soutiens (détail non affiché avec cette clé)", statut: "interne" },
      "6618":  { libelle: "Versé au-delà du net de salaire (charge de l'église, à confirmer : charge ou avance)", statut: "a_confirmer" },
      // Ressources
      "70410": { libelle: "Dons en argent", statut: "guide" },
      "70441": { libelle: "Offrandes et quêtes du culte", statut: "guide" },
      "70442": { libelle: "Dîmes", statut: "guide" },
      "70443": { libelle: "Offrandes des cultes en semaine", statut: "a_confirmer" },
      "706":   { libelle: "Revenus des manifestations (kermesses…)", statut: "guide" },
      // Contributions volontaires en nature (hors bilan, option)
      "90":    { libelle: "Contributions volontaires en nature – emplois", statut: "guide" },
      "91":    { libelle: "Contributions volontaires en nature – ressources", statut: "guide" }
    },

    // Catégories de dépenses proposées à l'écran. mode : dimanche, fonctionnement, fin_de_mois.
    depenses: [
      { code: "QUOTE",   libelle: "Quote-part bureau national", compte: "6521", modes: ["dimanche"], auto: true },
      { code: "CULTE",   libelle: "Achats du culte (vin, piles…)", compte: "6050", modes: ["dimanche", "fonctionnement"] },
      { code: "BUREAU",  libelle: "Fournitures de bureau (encre…)", compte: "6055", modes: ["dimanche", "fonctionnement"] },
      // ELEC (605E) : remplacé par SODECI et CIE ; gardé pour lire les saisies passées.
      { code: "ELEC",    libelle: "Électricité et eau (CIE, SODECI)", compte: "605E", modes: ["fonctionnement"], masque: true },
      { code: "EAU",     libelle: "SODECI (eau)", compte: "6051", modes: ["dimanche", "fonctionnement"] },
      { code: "ELECT",   libelle: "CIE (électricité)", compte: "6052", modes: ["dimanche", "fonctionnement"] },
      { code: "TRANSP",  libelle: "Transport et déplacements", compte: "6181", modes: ["dimanche", "fonctionnement"] },
      { code: "RECEPT",  libelle: "Réceptions et accueil", compte: "6383", modes: ["dimanche", "fonctionnement"] },
      { code: "MISSION", libelle: "Missions et évangélisation", compte: "6384", modes: ["dimanche", "fonctionnement"] },
      { code: "LOCAT",   libelle: "Locations (chaises, bâches, sono, salle)", compte: "622", modes: ["dimanche", "fonctionnement"] },
      { code: "TELEC",   libelle: "Téléphone et internet", compte: "628", modes: ["dimanche", "fonctionnement"] },
      { code: "AFFICH",  libelle: "Affiches et banderoles", compte: "627", modes: ["dimanche", "fonctionnement"] },
      { code: "FORMAT",  libelle: "Formation des responsables", compte: "633", modes: ["dimanche", "fonctionnement"] },
      { code: "PMATER",  libelle: "Petit matériel (ustensiles, rallonges…)", compte: "6056", modes: ["dimanche", "fonctionnement"] },
      { code: "REPAR",   libelle: "Entretien et réparations de l'église", compte: "624", modes: ["dimanche", "fonctionnement"] },
      { code: "ASSUR",   libelle: "Assurances (véhicule, bâtiment…)", compte: "625", modes: ["fonctionnement"], periode: true },
      { code: "ASSURP",  libelle: "Assurance des pasteurs et salariés", compte: "625P", modes: ["dimanche", "fonctionnement"], periode: true },
      { code: "TELEV",   libelle: "Soutien à la télévision de l'Église", compte: "6526", modes: ["dimanche", "fonctionnement"], chaine: true },
      { code: "VEHIC",   libelle: "Entretien du véhicule", compte: "624V", modes: ["fonctionnement"] },
      { code: "ORDUR",   libelle: "Enlèvement des ordures", compte: "6388", modes: ["dimanche", "fonctionnement"] },
      // GROUPES : remplacé par « Soutien à un département » ; gardé pour lire les saisies passées.
      { code: "GROUPES", libelle: "Activités des groupes (chorale…)", compte: "638", modes: ["dimanche", "fonctionnement"], masque: true },
      { code: "DEPART",  libelle: "Soutien à un département", compte: "6525", modes: ["dimanche", "fonctionnement"], departement: true },
      { code: "PASTDIM", libelle: "Versement à un pasteur (dimanche)", compte: "652", modes: ["dimanche"] },
      // Aides sociales : un même compte 6524, une catégorie par type (le total reste celui du compte).
      { code: "AIDE_ORPH",  libelle: "Aide sociale : orphelins", compte: "6524", modes: ["dimanche", "fonctionnement"], aide: true },
      { code: "AIDE_DEMUN", libelle: "Aide sociale : démunis", compte: "6524", modes: ["dimanche", "fonctionnement"], aide: true },
      { code: "AIDE_MALAD", libelle: "Aide sociale : maladie", compte: "6524", modes: ["dimanche", "fonctionnement"], aide: true },
      { code: "AIDE_DEUIL", libelle: "Aide sociale : deuil", compte: "6524", modes: ["dimanche", "fonctionnement"], aide: true },
      { code: "AIDE_MARI",  libelle: "Aide sociale : mariage", compte: "6524", modes: ["dimanche", "fonctionnement"], aide: true },
      { code: "AIDES",   libelle: "Aide sociale : autre", compte: "6524", modes: ["dimanche", "fonctionnement"], aide: true },
      { code: "EPOUSES", libelle: "Soutien aux épouses de pasteurs", compte: "6522", modes: ["fin_de_mois"] },
      { code: "ETUD",    libelle: "Soutien aux étudiants en formation", compte: "6523", modes: ["fin_de_mois"] },
      { code: "AUTRES",  libelle: "Autre (à préciser)", libelleJournal: "Autre", compte: "658", modes: ["dimanche", "fonctionnement", "fin_de_mois"], precision: true }
    ],

    // Immobilisations possibles pour un legs ou un don en nature.
    immobilisations: [
      { code: "VEHIC", libelle: "Véhicule", compte: "245" },
      { code: "TERR",  libelle: "Terrain", compte: "22" },
      { code: "BATI",  libelle: "Bâtiment", compte: "2327" },
      { code: "MAT",   libelle: "Matériel et mobilier", compte: "244" }
    ],

    // Coupures du billetage (F CFA).
    coupures: {
      billets: [10000, 5000, 2000, 1000, 500],
      pieces: [500, 200, 100, 50, 25, 10, 5]
    },

    // Taux par défaut, modifiables à l'ouverture de l'exercice.
    defauts: {
      quotePartTaux: 0.12,          // 12 % des dîmes + offrandes du dimanche
      quotePartArrondi: 100,        // arrondi à la centaine supérieure, comme dans l'Excel 2026
      compteAPartNom: "",           // vide : pas de compte à part (il n'apparaît nulle part)
      compteAPartPoches: "",        // une poche par ligne (vide : pas de poches)
      assurancesListe: "",          // « nom ; montant par personne ; durée (mois, trimestre, semestre, an) »
      assurancesDroits: "",         // « nom de la personne ; assurance 1 | assurance 2 »
      sansRetenues: "",             // un nom par ligne : salariés NON soumis aux retenues (ni ITS, ni CNPS)
      cnpsRetraiteSalarie: 0.063,   // à confirmer auprès de la CNPS
      cnpsRetraiteEmployeur: 0.077,
      cnpsRetraitePlafond: 3375000,
      cnpsPrestationsFamiliales: 0.05,
      cnpsMaternite: 0.0075,
      cnpsAccidentTravail: 0.02,
      cnpsPlafondPetit: 70000,
      cmuSalarie: 500,
      cmuEmployeur: 500
    }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = PLAN;
  else root.PLAN = PLAN;
})(this);
