// Tests du moteur comptable. Lancer : node tests/test-compta.js
var assert = require("assert");
var C = require("../js/compta.js");
var ok = 0;
function t(nom, f) { f(); ok++; console.log("ok - " + nom); }

// Dimanche 4 janvier 2026, tiré du fichier Excel 2026.
var detail = {
  offrande: { b10000: 8, b5000: 7, b2000: 24, b1000: 80, b500: 117, p100: 19, p50: 4 },
  dime:     { b10000: 88, b5000: 38, b2000: 17, b1000: 17, b500: 9 }
};

t("billetage du 4 janvier 2026 = Excel", function () {
  var r = C.totalBilletage(detail);
  assert.strictEqual(r.offrande, 303600);
  assert.strictEqual(r.dime, 1125500);
  assert.strictEqual(r.total, 1429100);
});

t("quote-part 12 % arrondie à la centaine supérieure = Excel (4 dimanches de janvier)", function () {
  assert.strictEqual(C.quotePart(1429100), 171500);
  assert.strictEqual(C.quotePart(1033930), 124100);
  assert.strictEqual(C.quotePart(1131500), 135800);
  assert.strictEqual(C.quotePart(678700), 81500);
});

t("offrandes du soir sans quote-part", function () {
  var l = C.ecrituresBilletage({ id: "B2", date: "2027-01-06", type: "soir", detail: { offrande: { b1000: 10 } } });
  assert.strictEqual(l.length, 1);
  assert.strictEqual(l[0].credit, "70443");
  assert.strictEqual(l[0].montant, 10000);
});

t("contrôle du billetage : écart par coupure", function () {
  var recompte = JSON.parse(JSON.stringify(detail));
  recompte.dime.b5000 = 37;
  var c = C.controleBilletage(detail, recompte);
  assert.strictEqual(c.conforme, false);
  assert.strictEqual(c.ecarts.length, 1);
  assert.strictEqual(c.ecartMontant, -5000);
  assert.strictEqual(C.controleBilletage(detail, detail).conforme, true);
});

// Une petite année complète.
var E = [];
E = E.concat(C.ecrituresOuverture("2027-01-01", 200000, 5000000, 0));
E = E.concat(C.ecrituresBilletage({ id: "B1", date: "2027-01-03", type: "dimanche", detail: detail }));
E = E.concat(C.ecrituresDepense({ id: "D1", date: "2027-01-03", mode: "dimanche", categorie: "CULTE", beneficiaire: "vin", montant: 20000, moyen: "caisse" }));
E = E.concat(C.ecrituresDepense({ id: "D2", date: "2027-01-31", mode: "fin_de_mois", categorie: "EPOUSES", beneficiaire: "Mme X", montant: 50000, moyen: "caisse" }));
E = E.concat(C.ecrituresDepense({ id: "D3", date: "2027-01-15", mode: "fonctionnement", categorie: "ASSUR", beneficiaire: "véhicule du pasteur", montant: 150000, moyen: "banque" }));
E = E.concat(C.ecrituresMouvement({ id: "M1", date: "2027-01-04", nature: "versement_banque", montant: 1000000 }));
E = E.concat(C.ecrituresDon({ id: "G1", date: "2027-01-10", donateur: "M. Y", forme: "argent", moyen: "caisse", montant: 300000 }));
E = E.concat(C.ecrituresDon({ id: "G2", date: "2027-01-12", donateur: "Famille Z", forme: "nature", immobilisation: "VEHIC", description: "Véhicule", montant: 4000000 }));
E = E.concat(C.ecrituresSalaire({ id: "S1", date: "2027-01-31", pasteur: "Pasteur A", brut: 300000, its: 15000 }));

t("chaque écriture est équilibrée (débit = crédit)", function () {
  assert.ok(C.verifierEquilibre(E));
});

t("salaire : net + retenues = brut", function () {
  var s = C.calculSalaire(300000, 15000);
  assert.strictEqual(s.net + s.its + s.cnpsSalarie, 300000);
  assert.strictEqual(s.cnpsSalarie, Math.round(300000 * 0.063) + 500);
});

t("bilan équilibré, legs en immobilisation", function () {
  var b = C.bilan(E, "2027-12-31");
  assert.ok(b.equilibre, JSON.stringify(b));
  assert.ok(b.actif.some(function (a) { return a.compte === "245" && a.montant === 4000000; }));
  assert.ok(b.passif.some(function (p) { return p.compte === "167" && p.montant === 4000000; }));
});

t("compte de résultat : ressources − emplois", function () {
  var r = C.compteDeResultat(E, "2027-01-01", "2027-12-31");
  var s = C.calculSalaire(300000, 15000);
  assert.strictEqual(r.totalRessources, 1429100 + 300000);
  assert.strictEqual(r.totalEmplois, 171500 + 20000 + 50000 + 150000 + 300000 + s.chargesEglise);
  assert.strictEqual(r.resultat, r.totalRessources - r.totalEmplois);
});

t("soldes caisse et banque reportés", function () {
  var s = C.soldes(E);
  var net = C.calculSalaire(300000, 15000).net;
  assert.strictEqual(s["571"], 200000 + 1429100 - 171500 - 20000 - 50000 - 1000000 + 300000);
  assert.strictEqual(s["5211"], 5000000 + 1000000 - 150000 - net);
});

t("dettes CNPS et ITS suivies jusqu'au paiement", function () {
  var s = C.soldes(E);
  assert.strictEqual(-s["447"], 15000);
  var c = C.calculSalaire(300000, 15000);
  assert.strictEqual(-s["431"], c.cnpsSalarie + c.chargesEglise);
  var E2 = E.concat(C.ecrituresMouvement({ id: "M2", date: "2027-02-15", nature: "paiement_its", montant: 15000 }));
  assert.strictEqual(C.soldes(E2)["447"] || 0, 0);
});

t("annulation : la contre-passation remet les soldes", function () {
  var avant = C.soldes(E)["571"];
  var E2 = E.concat(C.ecrituresAnnulation(E, "D1", "2027-01-05", "erreur de montant"));
  assert.strictEqual(C.soldes(E2)["571"], avant + 20000);
  assert.ok(C.operationAnnulee(E2, "D1"));
  assert.ok(C.verifierEquilibre(E2));
});

t("flux de trésorerie : les virements caisse-banque ne comptent pas", function () {
  var f = C.fluxTresorerie(E, "2027-01-01", "2027-12-31");
  var s0 = C.soldes(E.filter(function (e) { return e.type === "ouverture"; }));
  var s1 = C.soldes(E);
  var variation = (s1["571"] + s1["5211"]) - (s0["571"] + s0["5211"]);
  assert.strictEqual(f.variation, variation);
});

t("récapitulatif mensuel", function () {
  var r = C.recapMensuel(E, "2027-01");
  assert.strictEqual(r.dimes, 1125500);
  assert.strictEqual(r.offrandesDimanche, 303600);
  assert.strictEqual(r.quotePart, 171500);
  assert.strictEqual(r.depensesDimanche, 20000);
  assert.strictEqual(r.depensesAutres, 200000);
});

t("compte à part : mise de côté et retour = virements internes, dépense payée par ce compte", function () {
  var E = [].concat(
    C.ecrituresOuverture("2027-01-01", 500000, 1000000, 0, 20000),
    C.ecrituresMouvement({ id: "M1", date: "2027-01-03", nature: "vers_compte_part", montant: 60000 }),
    C.ecrituresDepense({ id: "D1", date: "2027-02-01", mode: "fonctionnement", categorie: "ASSURP", beneficiaire: "assureur", montant: 70000, moyen: "apart" }),
    C.ecrituresMouvement({ id: "M2", date: "2027-02-02", nature: "depuis_compte_part", montant: 5000 }));
  var s = C.soldes(E);
  assert.strictEqual(s["5381"], 20000 + 60000 - 70000 - 5000);
  assert.strictEqual(s["571"], 500000 - 60000 + 5000);
  var cr = C.compteDeResultat(E.filter(function (e) { return e.type !== "ouverture"; }), "2027-01-01", "2027-12-31");
  assert.strictEqual(cr.totalEmplois, 70000); // seule l'assurance est une charge
  assert.strictEqual(C.recapMensuel(E, "2027-01").totalDepenses, 0); // la mise de côté n'est pas une dépense
  assert.strictEqual(C.recapMensuel(E, "2027-02").depensesAutres, 70000);
  var fl = C.fluxTresorerie(E, "2027-01-01", "2027-12-31");
  assert.strictEqual(fl.totalSorties, 70000); assert.strictEqual(fl.totalEntrees, 0);
  assert.ok(C.bilan(E, "2027-12-31").equilibre);
  assert.ok(C.verifierEquilibre(E));
});

t("compte à part : soldes par poche, somme = total, annulation écartée", function () {
  var o1 = C.ecrituresOuverture("2027-01-01", 0, 0, 0, 5000); // sans poche
  var m1 = C.ecrituresMouvement({ date: "2027-01-03", nature: "vers_compte_part", montant: 30000 });
  var m2 = C.ecrituresMouvement({ date: "2027-01-03", nature: "vers_compte_part", montant: 2500 });
  var dep = C.ecrituresDepense({ date: "2027-01-31", mode: "fonctionnement", categorie: "ASSURP", montant: 20000, moyen: "apart" });
  var annul = C.ecrituresMouvement({ date: "2027-01-10", nature: "vers_compte_part", montant: 9999 });
  [o1, m1.concat(m2), dep, annul].forEach(function (l, i) { l.forEach(function (e) { e.ref = "OP" + i; }); });
  var E = [].concat(o1, m1, m2, dep, annul, C.ecrituresAnnulation(annul, "OP3", "2027-01-11"));
  var ops = [{ id: "OP1", donnees: { poches: (function () { var p = {}; p[m1[0].id] = "Assurances"; p[m2[0].id] = "Télévision"; return p; })() } },
             { id: "OP2", donnees: { poches: (function () { var p = {}; p[dep[0].id] = "Assurances"; return p; })() } },
             { id: "OP3", donnees: { poches: (function () { var p = {}; p[annul[0].id] = "Télévision"; return p; })() } }];
  var sp = C.soldesPoches(E, ops);
  assert.deepStrictEqual(sp, { "": 5000, "Assurances": 10000, "Télévision": 2500 });
  var tot = Object.keys(sp).reduce(function (t, k) { return t + sp[k]; }, 0);
  assert.strictEqual(tot, C.soldes(E)["5381"]);
});

t("catégories : télévision (nom de chaîne), entretien du véhicule, assurance des salariés avec période et nom", function () {
  var tv = C.ecrituresDepense({ date: "2027-01-03", mode: "dimanche", categorie: "TELEV", beneficiaire: "Chaîne Exemple", montant: 2500, moyen: "caisse" })[0];
  assert.strictEqual(tv.debit, "6526"); assert.strictEqual(tv.libelle, "Soutien à la télévision de l'Église – Chaîne Exemple");
  var ve = C.ecrituresDepense({ date: "2027-01-05", mode: "fonctionnement", categorie: "VEHIC", montant: 15000, moyen: "caisse" })[0];
  assert.strictEqual(ve.debit, "624V");
  var as = C.ecrituresDepense({ date: "2027-03-31", mode: "fonctionnement", categorie: "ASSURP", montant: 180000, moyen: "apart", assurNom: "Assurance Exemple", periode: "Semestriel", periodeDebut: "2027-04-01" })[0];
  assert.strictEqual(as.libelle, "Assurance des pasteurs et salariés – Assurance Exemple – paiement semestriel à partir du 01/04/2027");
  assert.strictEqual(as.montant, 180000); assert.strictEqual(as.credit, "5381");
});

t("salaire sans retenues : ni ITS, ni CNPS, ni charges ; coût = salaire versé ; libellé le dit", function () {
  var e = C.ecrituresSalaire({ date: "2027-01-31", mois: "2027-01", pasteur: "Salarié Exemple", brut: 75000, its: 5000, moyen: "caisse", sansRetenues: true });
  assert.strictEqual(e.length, 1);
  assert.strictEqual(e[0].montant, 75000); assert.strictEqual(e[0].debit, "6611"); assert.strictEqual(e[0].credit, "571");
  assert.ok(/retenues non calculées/.test(e[0].libelle));
  var avec = C.ecrituresSalaire({ date: "2027-01-31", mois: "2027-01", pasteur: "Salarié Exemple", brut: 75000, its: 0, moyen: "caisse" });
  assert.ok(avec.length > 1 && avec.some(function (x) { return x.credit === "431"; }));
});

t("montant réellement remis : caisse baisse du remis, cotisations et ITS dus en entier, écart visible", function () {
  var base = { date: "2027-01-31", mois: "2027-01", pasteur: "Salarié Exemple", brut: 120000, its: 3000, moyen: "caisse" };
  var c = C.calculSalaire(120000, 3000);
  function total(l, d, cr) { return l.filter(function (e) { return (!d || e.debit === d) && (!cr || e.credit === cr); }).reduce(function (t, e) { return t + e.montant; }, 0); }
  // remis = net (par défaut)
  var e0 = C.ecrituresSalaire(base);
  assert.strictEqual(total(e0, null, "571"), c.net); assert.strictEqual(total(e0, null, "422"), 0);
  // remis < net : le reste est dû au salarié
  var e1 = C.ecrituresSalaire(Object.assign({}, base, { remis: 100000 }));
  assert.strictEqual(total(e1, null, "571"), 100000); assert.strictEqual(total(e1, null, "422"), c.net - 100000);
  assert.strictEqual(total(e1, null, "447"), 3000); assert.strictEqual(total(e1, null, "431"), c.cnpsSalarie + c.chargesEglise);
  assert.strictEqual(total(e1, "6611"), 120000);
  // remis > net : surplus en charge de l'église (6618), cotisations toujours dues
  var e2 = C.ecrituresSalaire(Object.assign({}, base, { remis: 120000 }));
  assert.strictEqual(total(e2, null, "571"), 120000); assert.strictEqual(total(e2, "6618"), 120000 - c.net);
  assert.strictEqual(total(e2, null, "447"), 3000); assert.strictEqual(total(e2, null, "431"), c.cnpsSalarie + c.chargesEglise);
  // remis = 0 : tout le net est dû
  var e3 = C.ecrituresSalaire(Object.assign({}, base, { remis: 0 }));
  assert.strictEqual(total(e3, null, "571"), 0); assert.strictEqual(total(e3, null, "422"), c.net);
  // bilan : dettes visibles, et elles baissent quand on paie ; débit = crédit partout
  var ouv = C.ecrituresOuverture("2027-01-01", 500000, 1000000, 0);
  var pay = C.ecrituresMouvement({ date: "2027-02-10", nature: "paiement_cnps", montant: 5000 })
    .concat(C.ecrituresMouvement({ date: "2027-02-10", nature: "reste_salaire_caisse", montant: c.net - 100000 }));
  var b1 = C.bilan(ouv.concat(e1), "2027-01-31"), b2 = C.bilan(ouv.concat(e1, pay), "2027-02-28");
  function lib(b, k) { var x = b.passif.filter(function (l) { return l.compte === k; })[0]; return x ? x.libelle + "=" + x.montant : ""; }
  assert.strictEqual(lib(b1, "422"), "Salaires restant dus aux salariés=" + (c.net - 100000));
  assert.strictEqual(lib(b1, "447"), "Impôt sur salaires (ITS) à payer=3000");
  assert.strictEqual(lib(b1, "431"), "Cotisations CNPS à payer=" + (c.cnpsSalarie + c.chargesEglise));
  assert.strictEqual(lib(b2, "422"), ""); assert.strictEqual(lib(b2, "431"), "Cotisations CNPS à payer=" + (c.cnpsSalarie + c.chargesEglise - 5000));
  assert.ok(b1.equilibre && b2.equilibre && C.bilan(ouv.concat(e2), "2027-01-31").equilibre && C.bilan(ouv.concat(e3), "2027-01-31").equilibre);
});

t("grand-livre et balance : totaux égaux, concordance avec le journal, le compte de résultat et le bilan (ouverture et annulations comprises)", function () {
  var E = [], n = 0;
  function op(l) { var r = "OP" + (++n); l.forEach(function (e) { e.ref = r; }); E = E.concat(l); return r; }
  op(C.ecrituresOuverture("2027-01-01", 500000, 2000000, 100000));
  op(C.ecrituresBilletage({ date: "2027-01-03", type: "dimanche", detail: detail, taux: 0.12, arrondi: 25 }));
  op(C.ecrituresDepense({ date: "2027-01-03", mode: "dimanche", categorie: "TELEV", beneficiaire: "Chaîne Exemple", montant: 2500, moyen: "caisse" }));
  op(C.ecrituresSalaire({ date: "2027-01-31", mois: "2027-01", pasteur: "Salarié Exemple", brut: 120000, its: 3000, moyen: "caisse", remis: 100000 }));
  var ann = op(C.ecrituresDepense({ date: "2027-02-01", mode: "fonctionnement", categorie: "VEHIC", montant: 15000, moyen: "caisse" }));
  op(C.ecrituresAnnulation(E, ann, "2027-02-02", "erreur"));
  op(C.ecrituresMouvement({ date: "2027-02-10", nature: "paiement_cnps", montant: 5000 }));
  var b = C.balance(E, "2027-01-01", "2027-12-31");
  assert.ok(b.equilibree, JSON.stringify(b.totaux));
  var journal = E.filter(function (e) { return e.type !== "ouverture"; }).reduce(function (t, e) { return t + e.montant; }, 0);
  assert.strictEqual(b.totaux.mD, journal); assert.strictEqual(b.totaux.mC, journal);
  var ouv = E.filter(function (e) { return e.type === "ouverture"; }).reduce(function (t, e) { return t + e.montant; }, 0);
  assert.strictEqual(b.totaux.ouvD, ouv);
  // résultat : classes 6 et 7 de la balance = compte de résultat
  var cr = C.compteDeResultat(E.filter(function (e) { return e.type !== "ouverture"; }), "2027-01-01", "2027-12-31");
  var r67 = b.lignes.filter(function (l) { return /^[67]/.test(l.compte); }).reduce(function (t, l) { return t + l.finC - l.finD; }, 0);
  assert.strictEqual(r67, cr.resultat);
  // bilan : soldes des classes 1 à 5 = bilan, compte par compte
  var bi = C.bilan(E, "2027-12-31"), sb = {};
  bi.actif.forEach(function (l) { sb[l.compte] = l.montant; }); bi.passif.forEach(function (l) { if (l.compte !== "13") sb[l.compte] = -l.montant; });
  b.lignes.filter(function (l) { return /^[1-5]/.test(l.compte); }).forEach(function (l) { assert.strictEqual(l.finD - l.finC, sb[l.compte] || 0, l.compte); });
  // grand-livre : solde final de chaque compte = balance ; annulation présente des deux côtés
  var gl = C.grandLivre(E, "2027-01-01", "2027-12-31");
  gl.forEach(function (g) { var l = b.lignes.filter(function (x) { return x.compte === g.compte; })[0]; assert.strictEqual(g.solde, l.finD - l.finC, g.compte); assert.strictEqual(g.totalDebit, l.mD); assert.strictEqual(g.totalCredit, l.mC); });
  var v = gl.filter(function (g) { return g.compte === "624V"; })[0];
  assert.strictEqual(v.lignes.length, 2); assert.strictEqual(v.solde, 0);
  // exercice suivant : charges et produits de 2027 arrivent soldés dans le compte 13
  var b28 = C.balance(E, "2028-01-01", "2028-12-31");
  assert.ok(b28.equilibree);
  assert.ok(b28.lignes.every(function (l) { return !/^[67]/.test(l.compte); }));
  var l13 = b28.lignes.filter(function (l) { return l.compte === "13"; })[0];
  assert.strictEqual(l13.ouvC - l13.ouvD, cr.resultat);
});

t("écriture libre : plusieurs lignes, équilibre exigé, refus des erreurs, annulation, balance et bilan justes", function () {
  var E = C.ecrituresOuverture("2027-01-01", 100000, 500000, 0); E.forEach(function (e) { e.ref = "O1"; });
  var l = C.ecrituresLibre({ date: "2027-12-31", libelle: "Charges à payer de décembre", piece: "OD-1", lignes: [{ compte: "6051", debit: 30000 }, { compte: "6052", debit: 20000 }, { compte: "408", credit: 50000 }] });
  assert.strictEqual(l.length, 2); l.forEach(function (e) { e.ref = "L1"; assert.strictEqual(e.libelle, "Charges à payer de décembre"); assert.strictEqual(e.piece, "OD-1"); });
  var l2 = C.ecrituresLibre({ date: "2027-12-31", libelle: "Paiement en deux fois", lignes: [{ compte: "408", debit: 50000 }, { compte: "571", credit: 20000 }, { compte: "5211", credit: 30000 }] });
  l2.forEach(function (e) { e.ref = "L2"; });
  E = E.concat(l, l2);
  var b = C.balance(E, "2027-01-01", "2027-12-31"); assert.ok(b.equilibree);
  var s = C.soldes(E); assert.strictEqual(s["408"] || 0, 0); assert.strictEqual(s["571"], 80000); assert.strictEqual(s["5211"], 470000);
  assert.ok(C.bilan(E, "2027-12-31").equilibre);
  var ann = C.ecrituresAnnulation(E, "L2", "2028-01-02", "erreur"); assert.strictEqual(ann.length, 2);
  var s2 = C.soldes(E.concat(ann)); assert.strictEqual(s2["571"], 100000); assert.strictEqual(s2["408"], -50000);
  [[{ compte: "571", debit: 0 }, { compte: "5211", credit: 0 }], [{ compte: "571", debit: 10 }, { compte: "571", credit: 10 }],
   [{ compte: "571", debit: 10 }, { compte: "5211", credit: 9 }], [{ compte: "571", debit: 10 }], [{ compte: "571", debit: 10, credit: 10 }, { compte: "5211", credit: 10 }],
   [{ compte: "571", debit: -10 }, { compte: "5211", credit: -10 }]].forEach(function (L) {
    assert.throws(function () { C.ecrituresLibre({ date: "2027-01-01", libelle: "x", lignes: L }); });
  });
  assert.throws(function () { C.ecrituresLibre({ date: "2027-01-01", libelle: "", lignes: [{ compte: "571", debit: 1 }, { compte: "5211", credit: 1 }] }); });
});

console.log("\n" + ok + " tests réussis");


// Le numéro affiché dans l'appli doit être celui du cache (sw.js).
(function () {
  var fs = require("fs"), path = require("path"), racine = path.join(__dirname, "..");
  var sw = /var VERSION = "([^"]+)"/.exec(fs.readFileSync(path.join(racine, "sw.js"), "utf8"))[1];
  var app = /var VERSION_APPLI = "([^"]+)"/.exec(fs.readFileSync(path.join(racine, "js/app.js"), "utf8"))[1];
  if (sw !== app) { console.error("ÉCHEC version : sw.js " + sw + " ≠ app.js " + app); process.exit(1); }
  console.log("OK   version affichée = version du cache (" + app + ")");
})();
