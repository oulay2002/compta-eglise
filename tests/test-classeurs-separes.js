// Mode essai, classeur A, classeur B : rien ne part vers un autre classeur.
// Lancer depuis le dossier de l'appli : node tests/test-classeurs-separes.js
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "stockage.js"), "utf8");
const store = {};
const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const A = "https://script.google.com/macros/s/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/exec";
const B = "https://script.google.com/macros/s/BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB/exec";
const serveurs = { [A]: { Ecritures: [], Operations: [] }, [B]: { Ecritures: [], Operations: [] } };
let enLigne = true;
function chargerAppli() { // une « page » = un chargement du script
  const ctx = { console, Promise, setTimeout, JSON, Math, Number, String, Date, Object, localStorage: ls, navigator: { onLine: true },
    fetch: (url, opt) => new Promise((res, rej) => setTimeout(() => {
      if (!enLigne) { const e = new TypeError("Failed to fetch"); return rej(e); }
      const sv = serveurs[url]; if (!sv) return rej(new TypeError("adresse inconnue"));
      const c = JSON.parse(opt.body);
      if (c.cle !== "cle-" + (url === A ? "A" : "B")) return res({ json: () => ({ ok: false, erreur: "Clé d'accès incorrecte" }) });
      if (c.action === "lire") return res({ json: () => ({ ok: true, role: "saisie", donnees: { Ecritures: sv.Ecritures.slice(), Operations: sv.Operations.slice() } }) });
      c.lots.forEach(l => l.lignes.forEach(x => { if (!sv[l.feuille].some(y => y.id === x.id)) sv[l.feuille].push(x); }));
      res({ json: () => ({ ok: true }) });
    }, 2)) };
  ctx.window = ctx; ctx.CONFIG = { urlScript: "", nomEglise: "" };
  vm.createContext(ctx); vm.runInContext(src, ctx); return ctx.STOCKAGE;
}
const lot = (id, m) => [{ id, date: "2027-01-03", type: "billetage", donnees: {} }, [{ id: id + "-1", date: "2027-01-03", debit: "571", credit: "70442", montant: m }]];
const res = []; const check = (n, c, d) => res.push((c ? "OK   " : "ÉCHEC") + " " + n + (d ? " — " + d : ""));
const ids = sv => sv.Ecritures.concat(sv.Operations).map(x => x.id);
(async () => {
  let S = chargerAppli(); await S.charger();
  check("sans adresse : mode essai", S.modeEssai());
  await S.enregistrer(...lot("essai", 999));
  check("adresse de mauvaise forme refusée", /forme https:\/\/script\.google\.com/.test(S.enregistrerConnexion("Église X", "https://exemple.com/macros/s/abc/exec", "k")));
  check("adresse sans /exec refusée", !!S.enregistrerConnexion("Église X", A.replace("/exec", "/dev"), "k"));
  check("adresse sans clé refusée", /clé/.test(S.enregistrerConnexion("Église X", A, "")));
  check("adresse et clé acceptées", S.enregistrerConnexion("Église A", A, "cle-A") === "");
  S = chargerAppli(); await S.charger();
  check("classeur A branché, nom gardé", !S.modeEssai() && S.connexion().nom === "Église A" && S.etat.role === "saisie");
  check("essai absent des chiffres de A", S.etat.ecritures.length === 0);
  enLigne = false; await S.enregistrer(...lot("a1", 100)); enLigne = true;
  check("saisie de A gardée hors connexion", S.etat.enAttente === 1);
  // on change d'adresse avant l'envoi
  check("passage au classeur B accepté", S.enregistrerConnexion("Église B", B, "cle-B") === "");
  S = chargerAppli(); await S.charger(); await S.enregistrer(...lot("b1", 200)); await S.synchroniser();
  check("B ne reçoit ni l'essai ni la saisie de A", ids(serveurs[B]).sort().join() === "b1,b1-1", ids(serveurs[B]).join());
  check("B n'affiche que ses chiffres", S.etat.ecritures.map(e => e.id).join() === "b1-1");
  check("A n'a rien reçu de B", ids(serveurs[A]).length === 0);
  // retour à A : sa saisie en attente part vers A seulement
  check("retour à A sans retaper la clé", S.enregistrerConnexion("Église A", A, "") === "");
  S = chargerAppli(); await S.charger(); await S.synchroniser();
  check("la saisie de A part vers A, une fois", ids(serveurs[A]).sort().join() === "a1,a1-1", ids(serveurs[A]).join());
  check("A n'a ni l'essai ni B", !ids(serveurs[A]).some(i => /essai|b1/.test(i)));
  // retour au mode essai
  S.enregistrerConnexion("Église A", "", ""); S = chargerAppli(); await S.charger();
  check("retour au mode essai : seuls les essais", S.modeEssai() && S.etat.ecritures.map(e => e.id).join() === "essai-1");
  check("aucun essai parti vers un classeur", !ids(serveurs[A]).concat(ids(serveurs[B])).some(i => /essai/.test(i)));
  console.log(res.join("\n")); if (res.some(r => r.startsWith("ÉCHEC"))) process.exit(1);
})();
