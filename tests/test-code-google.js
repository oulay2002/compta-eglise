// Test du script Google (apps-script/Code.gs) avec un faux Google Sheets.
// Le faux classeur fait comme Sheets : dans une case qui n'est pas en texte brut,
// « 2027-01-03 » devient une date à minuit dans le fuseau du classeur et « 001 » devient 1.
// Lancer depuis le dossier de l'appli : node tests/test-code-google.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(process.argv[2] || path.join(__dirname, "..", "apps-script", "Code.gs"), "utf8");
const jour = (d, tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
function minuit(iso, tz) {
  const t = Date.parse(iso + "T00:00:00Z");
  for (let m = -15 * 60; m <= 15 * 60; m += 15) { const d = new Date(t + m * 60e3);
    const h = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
    if (jour(d, tz) === iso && (h === "00:00" || h === "24:00")) return d; }
  throw new Error("minuit " + iso + " " + tz);
}
function google(tz, ancienCode, actifEnWeb) {
  const props = {}, feuilles = {}; let enEditeur = true;
  const Feuille = () => { const val = [], fmt = []; const prot = [];
    const conv = (x, f) => { if (f === "@" || typeof x !== "string") return x;
      if (/^\d{4}-\d\d-\d\d$/.test(x)) return minuit(x, tz); if (/^\d+$/.test(x)) return Number(x); return x; };
    const o = { val, fmt, prot,
      appendRow: r => { val.push(r.slice()); fmt.push([]); }, setFrozenRows() {}, getLastRow: () => val.length, getMaxRows: () => 1000,
      getDataRange: () => ({ getValues: () => val.map(r => r.slice()) }),
      getRange: (a, b, n, m) => ({
        getValues: () => val.slice(a - 1, a - 1 + n).map(r => r.slice(b - 1, b - 1 + m)),
        setNumberFormat: f => { for (let i = 0; i < n; i++) { (fmt[a - 1 + i] = fmt[a - 1 + i] || [])[b - 1] = f; } },
        setNumberFormats: F => F.forEach((r, i) => r.forEach((f, j) => { (fmt[a - 1 + i] = fmt[a - 1 + i] || [])[b - 1 + j] = f; })),
        setValues: V => V.forEach((r, i) => { val[a - 1 + i] = val[a - 1 + i] || []; r.forEach((x, j) => { val[a - 1 + i][b - 1 + j] = conv(x, (fmt[a - 1 + i] || [])[b - 1 + j]); }); })
      }),
      protect: () => { const p = { d: "", setDescription: t => { p.d = t; return p; }, getDescription: () => p.d, getEditors: () => [], removeEditors() {}, canDomainEdit: () => false, setDomainEdit() {} }; prot.push(p); return p; },
      getProtections: () => prot };
    return o; };
  const ss = { getId: () => "classeur-1", getSpreadsheetTimeZone: () => tz, getSheetByName: n => feuilles[n] || null, insertSheet: n => (feuilles[n] = Feuille()) };
  const env = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    SpreadsheetApp: { ProtectionType: { SHEET: "SHEET" }, getActiveSpreadsheet: () => (enEditeur || actifEnWeb ? ss : null), openById: id => { if (id !== "classeur-1") throw new Error("mauvais id"); return ss; } },
    Utilities: { formatDate: (d, z) => jour(d, z) }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => t }) } };
  const code = ancienCode || src;
  const lancer = () => new Function(...Object.keys(env), code + "\nreturn { doGet, doPost, installer };")(...Object.values(env));
  return { props, feuilles,
    installer: () => { enEditeur = true; lancer().installer(); },
    post: c => { enEditeur = false; return JSON.parse(lancer().doPost({ postData: { contents: JSON.stringify(c) } })); },
    get: q => { enEditeur = false; return JSON.parse(lancer().doGet({ parameter: q || {} })); } };
}
let ok = 0, ko = 0;
function verif(nom, f) { let r; try { r = f(); } catch (e) { r = false; nom += " [" + e.message + "]"; } r === true ? ok++ : (ko++, console.log("ÉCHEC " + nom)); }
const lots = [{ feuille: "Operations", lignes: [{ id: "O1", date: "2027-01-03", type: "billetage", donnees: { date: "2027-01-03", detail: { b10000: 5 } } }] },
  { feuille: "Ecritures", lignes: [{ id: "E1", date: "2027-01-03", libelle: "Dîmes", debit: "571", credit: "70442", montant: 1000, piece: "001", ref: "O1" },
    { id: "E2", date: "2027-07-04", libelle: "Été", debit: "571", credit: "70441", montant: 500, ref: "O1" }, { id: "E3", date: "2027-12-31", libelle: "Fin d'année", debit: "571", credit: "70441", montant: 250, ref: "O1" }] }];
const FUSEAUX = ["Africa/Abidjan", "Africa/Porto-Novo", "Europe/Paris", "Europe/London", "America/Los_Angeles", "America/Sao_Paulo", "Asia/Tokyo", "Pacific/Kiritimati", "Pacific/Pago_Pago"];
for (const tz of FUSEAUX) {
  const g = google(tz), t = tz + " : ";
  verif(t + "sans clés configurées : refus", () => g.post({ cle: "x", action: "lire" }).erreur === "Clés non configurées dans le script");
  g.props.CLE_SAISIE = "s"; g.props.CLE_LECTURE = "l";
  verif(t + "avant installer : erreur claire, pas de plantage", () => /lancez la fonction installer/.test(g.post({ cle: "s", action: "lire" }).erreur));
  g.installer(); g.installer();
  verif(t + "installer note le classeur", () => g.props.ID_CLASSEUR === "classeur-1");
  verif(t + "installer deux fois : une seule protection par feuille", () => Object.values(g.feuilles).every(f => f.prot.length === 1));
  verif(t + "adresse ouverte sans POST : rien n'est lu", () => g.get({ cle: "s", action: "lire" }).ok === false && !g.get({ cle: "s", action: "lire" }).donnees);
  verif(t + "clé fausse refusée", () => g.post({ cle: "faux", action: "lire" }).erreur === "Clé d'accès incorrecte");
  verif(t + "sans clé refusée", () => g.post({ action: "ajouter", lots }).erreur === "Clé d'accès incorrecte");
  verif(t + "clé de lecture ne peut pas écrire", () => g.post({ cle: "l", action: "ajouter", lots }).ok === false && g.feuilles.Ecritures.val.length === 1);
  verif(t + "ajout", () => g.post({ cle: "s", action: "ajouter", lots }).ajoutees === 4);
  verif(t + "renvoi ignoré, pas de doublon", () => g.post({ cle: "s", action: "ajouter", lots }).ignorees === 4 && g.feuilles.Ecritures.val.length === 4);
  const d = g.post({ cle: "l", action: "lire" }).donnees;
  verif(t + "dates relues au même jour (janvier, juillet, 31 décembre)", () => d.Ecritures.map(e => e.date).join() === "2027-01-03,2027-07-04,2027-12-31");
  verif(t + "date de l'opération et date dans « donnees » intactes", () => d.Operations[0].date === "2027-01-03" && JSON.parse(d.Operations[0].donnees).date === "2027-01-03");
  verif(t + "numéro de pièce « 001 » gardé, compte et identifiants en texte", () => d.Ecritures[0].piece === "001" && d.Ecritures[0].debit === "571" && d.Ecritures[0].id === "E1");
  verif(t + "montant gardé en nombre", () => d.Ecritures[0].montant === 1000);
  // ancienne version du script : lignes déjà écrites en dates par Sheets
  // (on suppose ici que l'ancien script a pu écrire, si le classeur actif lui était donné)
  const ancien = google(tz, fs.readFileSync(path.join(__dirname, "ancien-Code.gs"), "utf8"), true);
  ancien.props.CLE_SAISIE = "s"; ancien.props.CLE_LECTURE = "l"; ancien.installer();
  ancien.post({ cle: "s", action: "ajouter", lots });
  const avant = google(tz); Object.assign(avant.props, ancien.props); Object.assign(avant.feuilles, ancien.feuilles);
  avant.installer();
  const d2 = avant.post({ cle: "l", action: "lire" }).donnees;
  verif(t + "feuille déjà remplie par l'ancien script : jours relus justes après recollage", () => d2.Ecritures.map(e => e.date).join() === "2027-01-03,2027-07-04,2027-12-31");
  verif(t + "relancer installer n'efface rien", () => d2.Ecritures.length === 3 && d2.Operations.length === 1);
}
// ---------- Clé adjoint ----------
{
  const C = require("../js/compta.js");
  const g = google("Africa/Abidjan"); g.props.CLE_SAISIE = "s"; g.props.CLE_LECTURE = "l"; g.installer();
  const t = "clé adjoint : ";
  let n = 0; const id = p => p + (++n);
  // Une opération comme l'appli l'envoie : l'opération et ses écritures dans le même envoi.
  const envoi = (type, date, donnees, ecr) => { const op = { id: id("O"), date, type, donnees }; ecr.forEach(e => { e.ref = op.id; }); return [{ feuille: "Operations", lignes: [op] }, { feuille: "Ecritures", lignes: ecr }]; };
  const P = { nomEglise: "Église Exemple", pasteurs: "Pasteur Exemple ; 300000", soutiens: "Épouse Exemple ; EPOUSES ; 50000", sansRetenues: "Salarié Exemple", assurancesDroits: "Pasteur Exemple ; Assurance Exemple", compteAPartNom: "Épargne exemple" };
  g.post({ cle: "s", action: "ajouter", lots: envoi("parametres", "2027-01-01", P, []) });
  g.post({ cle: "s", action: "ajouter", lots: envoi("ouverture", "2027-01-01", {}, C.ecrituresOuverture("2027-01-01", 500000, 2000000, 0)) });
  g.post({ cle: "s", action: "ajouter", lots: envoi("billetage", "2027-01-03", {}, [{ id: id("E"), date: "2027-01-03", libelle: "Dîmes", debit: "571", credit: "70442", montant: 100000 }]) });
  const sal1 = envoi("salaire", "2027-01-31", { pasteur: "Pasteur Exemple", brut: 300000 }, C.ecrituresSalaire({ date: "2027-01-31", mois: "2027-01", pasteur: "Pasteur Exemple", brut: 300000, its: 10000, moyen: "banque" }));
  const sal2 = envoi("salaire", "2027-01-31", { pasteur: "Salarié Exemple", brut: 90000 }, C.ecrituresSalaire({ date: "2027-01-31", mois: "2027-01", pasteur: "Salarié Exemple", brut: 90000, its: 0, moyen: "caisse", sansRetenues: true }));
  [sal1, sal2].forEach(l => g.post({ cle: "s", action: "ajouter", lots: l }));
  g.post({ cle: "s", action: "ajouter", lots: envoi("depense", "2027-01-31", { categorie: "EPOUSES", beneficiaire: "Épouse Exemple" }, C.ecrituresDepense({ date: "2027-01-31", mode: "fin_de_mois", categorie: "EPOUSES", beneficiaire: "Épouse Exemple", montant: 50000, moyen: "caisse" })) });
  g.post({ cle: "s", action: "ajouter", lots: envoi("mouvement", "2027-02-10", { nature: "paiement_cnps" }, C.ecrituresMouvement({ date: "2027-02-10", nature: "paiement_cnps", montant: 20000 })) });
  const tout = g.post({ cle: "s", action: "lire" }).donnees;
  verif(t + "sans CLE_ADJOINT dans le script, aucune clé adjoint n'existe", () => g.post({ cle: "", action: "lire" }).ok === false);
  g.props.CLE_ADJOINT = "a";
  const r = g.post({ cle: "a", action: "lire" }), rl = g.post({ cle: "l", action: "lire" });
  const d = r.donnees, texte = JSON.stringify(d);
  verif(t + "rôle « adjoint »", () => r.ok && r.role === "adjoint");
  verif(t + "aucun nom ni montant de salaire, de soutien ou d'assurance par personne n'arrive", () => !/Pasteur Exemple|Salarié Exemple|Épouse Exemple|300000|"brut"/.test(texte));
  verif(t + "aucun compte de salaire, cotisation, ITS ou soutien", () => d.Ecritures.every(e => !["6611", "664", "6618", "422", "431", "447", "6522", "6523"].includes(e.debit) && !["6611", "664", "6618", "422", "431", "447", "6522", "6523"].includes(e.credit)));
  verif(t + "Paramètres : listes de personnes retirées, le reste gardé", () => { const p = JSON.parse(d.Operations.find(o => o.type === "parametres").donnees); return !("pasteurs" in p) && !("soutiens" in p) && !("sansRetenues" in p) && !("assurancesDroits" in p) && p.compteAPartNom === "Épargne exemple"; });
  verif(t + "feuille Parametres non envoyée", () => d.Parametres.length === 0);
  const sold = E => C.soldes(E);
  const vrai = sold(tout.Ecritures), adj = sold(d.Ecritures);
  verif(t + "soldes de caisse, banque, épargne et compte à part identiques aux vrais", () => ["571", "5211", "521E", "5381"].every(k => (vrai[k] || 0) === (adj[k] || 0)));
  verif(t + "regroupé par jour, sans détail par personne", () => d.Ecritures.filter(e => e.type === "reserve").map(e => e.date + ":" + e.debit + "/" + e.credit).join() === "2027-01-31:6619/4719,2027-01-31:6619/5211,2027-01-31:6619/571,2027-02-10:4719/5211", d.Ecritures.filter(e => e.type === "reserve").map(e => e.date + ":" + e.debit + "/" + e.credit + "=" + e.montant).join(" "));
  const cr = (E) => C.compteDeResultat(E, "2027-01-01", "2027-12-31").resultat;
  verif(t + "résultat de l'exercice identique au vrai", () => cr(tout.Ecritures) === cr(d.Ecritures));
  const dettes = E => { const s = C.soldes(E); return (s["422"] || 0) + (s["431"] || 0) + (s["447"] || 0) + (s["4719"] || 0); };
  verif(t + "total des dettes de salaires identique au vrai (sans détail)", () => dettes(tout.Ecritures) === dettes(d.Ecritures) && dettes(d.Ecritures) !== 0);
  verif(t + "débit = crédit pour l'adjoint", () => C.bilan(d.Ecritures, "2027-12-31").equilibre);
  verif(t + "clé de lecture : même tri que l'adjoint (rôle « lecture » gardé)", () => rl.role === "lecture" && JSON.stringify(rl.donnees) === texte);
  verif(t + "clé de saisie : reçoit tout", () => JSON.stringify(tout).includes("Pasteur Exemple") && tout.Ecritures.some(e => e.debit === "6611"));
  const nb = () => g.feuilles.Ecritures.val.length;
  const avant = nb();
  const bil = envoi("billetage", "2027-02-07", {}, [{ id: id("E"), date: "2027-02-07", libelle: "Offrandes", debit: "571", credit: "70441", montant: 40000 }]);
  verif(t + "peut saisir un billetage", () => g.post({ cle: "a", action: "ajouter", lots: bil }).ajoutees === 2 && nb() === avant + 1);
  const refus = (nom, lots) => verif(t + "refusé : " + nom, () => { const k = nb(), x = g.post({ cle: "a", action: "ajouter", lots }); return x.ok === false && x.refuse === true && nb() === k; });
  refus("un salaire", envoi("salaire", "2027-02-28", {}, C.ecrituresSalaire({ date: "2027-02-28", pasteur: "X", brut: 1000, its: 0, moyen: "caisse" })));
  refus("des paramètres", envoi("parametres", "2027-02-28", { pasteurs: "" }, []));
  refus("des soldes de départ", envoi("ouverture", "2027-02-28", {}, C.ecrituresOuverture("2027-02-28", 1, 1, 0)));
  refus("un paiement CNPS", envoi("mouvement", "2027-02-28", {}, C.ecrituresMouvement({ date: "2027-02-28", nature: "paiement_cnps", montant: 1 })));
  refus("un soutien de fin de mois classé « Autre »", envoi("depense", "2027-02-28", {}, C.ecrituresDepense({ date: "2027-02-28", mode: "fin_de_mois", categorie: "AUTRES", precision: "Soutien", montant: 1, moyen: "caisse" })));
  refus("un soutien à une épouse", envoi("depense", "2027-02-28", {}, C.ecrituresDepense({ date: "2027-02-28", mode: "fin_de_mois", categorie: "EPOUSES", montant: 1, moyen: "caisse" })));
  refus("l'annulation d'un salaire qu'il ne voit pas", envoi("annulation", "2027-02-28", { ref: sal1[0].lignes[0].id }, C.ecrituresAnnulation(tout.Ecritures, sal1[0].lignes[0].id, "2027-02-28")));
  refus("l'annulation d'une ligne « Opérations réservées »", envoi("annulation", "2027-02-28", { ref: "RESERVE" }, C.ecrituresAnnulation(d.Ecritures, "RESERVE", "2027-02-28")));
  refus("une écriture rattachée à une opération existante", [{ feuille: "Operations", lignes: [] }, { feuille: "Ecritures", lignes: [{ id: id("E"), date: "2027-02-28", libelle: "x", debit: "5211", credit: "571", montant: 1, ref: sal1[0].lignes[0].id }] }]);
  refus("une écriture libre", envoi("ecriture_libre", "2027-02-28", {}, C.ecrituresLibre({ date: "2027-02-28", libelle: "Reclassement", lignes: [{ compte: "5211", debit: 100 }, { compte: "571", credit: 100 }] })));
  refus("une écriture libre déguisée en dépense", envoi("depense", "2027-02-28", {}, C.ecrituresLibre({ date: "2027-02-28", libelle: "Reclassement", lignes: [{ compte: "5211", debit: 100 }, { compte: "571", credit: 100 }] })));
  refus("la feuille Parametres", [{ feuille: "Parametres", lignes: [{ cle: "x", valeur: "y" }] }]);
  const ann = envoi("annulation", "2027-02-08", { ref: bil[0].lignes[0].id }, C.ecrituresAnnulation(g.post({ cle: "a", action: "lire" }).donnees.Ecritures, bil[0].lignes[0].id, "2027-02-08"));
  verif(t + "peut annuler sa propre saisie visible", () => g.post({ cle: "a", action: "ajouter", lots: ann }).ok === true);
  verif(t + "clé de saisie : toujours tout permis", () => g.post({ cle: "s", action: "ajouter", lots: envoi("salaire", "2027-02-28", {}, C.ecrituresSalaire({ date: "2027-02-28", pasteur: "Pasteur Exemple", brut: 300000, its: 0, moyen: "banque" })) }).ok === true);
  g.post({ cle: "s", action: "ajouter", lots: envoi("ecriture_libre", "2027-03-31", { libelle: "Reclassement" }, C.ecrituresLibre({ date: "2027-03-31", libelle: "Reclassement salaire Pasteur Exemple", lignes: [{ compte: "6611", debit: 5000 }, { compte: "5211", credit: 5000 }] })) });
  g.post({ cle: "s", action: "ajouter", lots: envoi("ecriture_libre", "2027-03-31", { libelle: "Charges à payer" }, C.ecrituresLibre({ date: "2027-03-31", libelle: "Électricité à payer", lignes: [{ compte: "6052", debit: 7000 }, { compte: "408", credit: 7000 }] })) });
  const dl = g.post({ cle: "l", action: "lire" }).donnees;
  verif(t + "écriture libre sur un compte de salaires : cachée aux clés de lecture et adjoint", () => !JSON.stringify(dl).includes("Pasteur Exemple") && !dl.Ecritures.some(e => e.debit === "6611"));
  verif(t + "écriture libre ordinaire : visible aux clés de lecture et adjoint", () => dl.Ecritures.some(e => e.debit === "6052" && e.credit === "408"));
  verif(t + "clé de lecture : toujours refusée en écriture", () => g.post({ cle: "l", action: "ajouter", lots: bil }).ok === false);
}
console.log(ok + " contrôles réussis, " + ko + " échec(s) sur " + FUSEAUX.length + " fuseaux");
if (ko) process.exit(1);
