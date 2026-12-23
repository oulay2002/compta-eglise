/*
 * PLAN DE COMPTES ET CATÉGORIES – à faire relire par le responsable comptable.
 * C'est le seul fichier à modifier pour changer un numéro de compte, un libellé
 * ou une catégorie. Les numéros marqués "guide" viennent du guide d'application
 * SYCEBNL (OHADA) ; les autres sont marqués "a_confirmer".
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
      "422":   { libelle: "Personnel, rémunérations dues", statut: "a_confirmer" },
      "431":   { libelle: "CNPS, cotisations à payer", statut: "a_confirmer" },
      "447":   { libelle: "État, impôts retenus sur salaires (ITS)", statut: "a_confirmer" },
      // Trésorerie
      "5211":  { libelle: "Banque", statut: "guide" },
      "521E":  { libelle: "Banque, compte d'épargne", statut: "a_confirmer" },
      "571":   { libelle: "Caisse", statut: "guide" },
      // Emplois
      "6050":  { libelle: "Autres achats (culte : vin, piles…)", statut: "guide" },
      "6055":  { libelle: "Fournitures de bureau", statut: "guide" },
      "605E":  { libelle: "Électricité et eau", statut: "a_confirmer" },
      "6181":  { libelle: "Voyages et déplacements", statut: "guide" },
      "624":   { libelle: "Entretien et réparations", statut: "a_confirmer" },
      "625":   { libelle: "Primes d'assurance", statut: "a_confirmer" },
      "631":   { libelle: "Frais bancaires", statut: "a_confirmer" },
      "638":   { libelle: "Activités des groupes (chorale…)", statut: "a_confirmer" },
      "6383":  { libelle: "Réceptions", statut: "guide" },
      "652":   { libelle: "Subventions et soutiens versés", statut: "guide" },
      "6521":  { libelle: "Quote-part versée au bureau national", statut: "a_confirmer" },
      "6522":  { libelle: "Soutien aux épouses de pasteurs", statut: "a_confirmer" },
      "6523":  { libelle: "Soutien aux étudiants pasteurs en formation", statut: "a_confirmer" },
      "6524":  { libelle: "Aides sociales aux fidèles", statut: "a_confirmer" },
      "658":   { libelle: "Autres charges de fonctionnement", statut: "a_confirmer" },
      "6611":  { libelle: "Rémunérations des pasteurs et employés", statut: "guide" },
      "664":   { libelle: "Charges sociales (part de l'église)", statut: "guide" },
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
      { code: "ELEC",    libelle: "Électricité et eau (CIE, SODECI)", compte: "605E", modes: ["fonctionnement"] },
      { code: "TRANSP",  libelle: "Transport et déplacements", compte: "6181", modes: ["dimanche", "fonctionnement"] },
      { code: "RECEPT",  libelle: "Réceptions et accueil", compte: "6383", modes: ["dimanche", "fonctionnement"] },
      { code: "REPAR",   libelle: "Entretien et réparations de l'église", compte: "624", modes: ["fonctionnement"] },
      { code: "ASSUR",   libelle: "Assurances (véhicule du pasteur…)", compte: "625", modes: ["fonctionnement"] },
      { code: "GROUPES", libelle: "Activités des groupes (chorale…)", compte: "638", modes: ["dimanche", "fonctionnement"] },
      { code: "PASTDIM", libelle: "Versement à un pasteur (dimanche)", compte: "652", modes: ["dimanche"] },
      { code: "AIDES",   libelle: "Aides sociales aux fidèles", compte: "6524", modes: ["dimanche", "fonctionnement"] },
      { code: "EPOUSES", libelle: "Soutien aux épouses de pasteurs", compte: "6522", modes: ["fin_de_mois"] },
      { code: "ETUD",    libelle: "Soutien aux étudiants en formation", compte: "6523", modes: ["fin_de_mois"] },
      { code: "AUTRES",  libelle: "Autres charges de fonctionnement", compte: "658", modes: ["dimanche", "fonctionnement", "fin_de_mois"] }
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
