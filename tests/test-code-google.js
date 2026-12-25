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
console.log(ok + " contrôles réussis, " + ko + " échec(s) sur " + FUSEAUX.length + " fuseaux");
if (ko) process.exit(1);
