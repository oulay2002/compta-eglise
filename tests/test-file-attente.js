// File d'attente hors connexion : ni perte ni doublon, envois concurrents.
// Lancer depuis le dossier de l'appli : node tests/test-file-attente.js
const fs = require("fs"), vm = require("vm");
const dir = process.argv[2] || require("path").join(__dirname, "..");
const store = {};
const serveur = { Ecritures: [], Operations: [], appels: 0 };
let enLigne = false, perdreReponse = false;
const ctx = {
  console, Promise, setTimeout, JSON, Math, Number, String, Date, Object,
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  fetch: (url, opt) => new Promise((res, rej) => setTimeout(() => {
    serveur.appels++;
    if (!enLigne) return rej(new Error("Failed to fetch"));
    const c = JSON.parse(opt.body);
    if (c.action === "lire") return res({ json: () => ({ ok: true, role: "saisie", donnees: { Ecritures: serveur.Ecritures.slice(), Operations: serveur.Operations.slice() } }) });
    c.lots.forEach(l => l.lignes.forEach(x => { if (!serveur[l.feuille].some(y => y.id === x.id)) serveur[l.feuille].push(x); }));
    if (perdreReponse) { perdreReponse = false; return rej(new Error("réponse perdue")); }
    res({ json: () => ({ ok: true }) });
  }, 5))
};
ctx.window = ctx; ctx.CONFIG = { urlScript: "https://script.exemple/exec" };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(dir + "/js/stockage.js", "utf8"), ctx);
// Essais faits sur cet appareil avant de brancher le vrai classeur (mode essai).
store["compta_eglise_cache_v1"] = JSON.stringify({ Ecritures: [{ id: "essai-1", date: "2026-12-27", debit: "571", credit: "70442", montant: 999000 }], Operations: [{ id: "essai-op", date: "2026-12-27", type: "billetage", donnees: {} }] });
store["compta_eglise_role_v1"] = JSON.stringify("saisie");
const S = ctx.STOCKAGE; S.definirCle("cle-test");
const res = []; const check = (n, c, d) => res.push((c ? "OK   " : "ÉCHEC") + " " + n + (d ? " — " + d : ""));
const lot = i => [{ id: "op" + i, date: "2027-01-0" + i, type: "test", donnees: {} }, [{ id: "op" + i + "-1", date: "2027-01-0" + i, debit: "571", credit: "70441", montant: 1000 * i }]];
(async () => {
  await S.charger();
  check("hors connexion, pas encore de clé validée : aucun essai affiché", !S.etat.ecritures.some(e => /^essai/.test(e.id)), S.etat.ecritures.length + " écriture(s)");
  check("hors connexion, clé jamais validée : pas de droit de saisie", S.etat.role !== "saisie");
  enLigne = true; await S.charger(); enLigne = false; await S.charger();
  check("hors connexion au démarrage : marqué pas à jour", S.etat.aJour === false);
  check("les essais de l'appareil ne sont pas mêlés au vrai classeur", !S.etat.ecritures.some(e => /^essai/.test(e.id)));
  check("les essais restent signalés et effaçables", S.essaisPresents() === 1);
  for (let i = 1; i <= 3; i++) await S.enregistrer(...lot(i));
  check("3 saisies gardées sur l'appareil", S.etat.enAttente === 3 && S.etat.ecritures.length === 3, "en attente " + S.etat.enAttente);
  check("rien chez le serveur", serveur.Ecritures.length === 0);
  enLigne = true; perdreReponse = true;
  // deux synchronisations lancées en même temps + une saisie pendant l'envoi
  const a = S.synchroniser(), b = S.synchroniser();
  const c = S.enregistrer(...lot(4));
  await Promise.all([a, b, c]);
  await S.synchroniser();
  const ids = serveur.Ecritures.map(e => e.id).sort();
  check("toutes les saisies arrivent au serveur", ids.join() === "op1-1,op2-1,op3-1,op4-1", ids.join());
  check("aucun doublon au serveur", new Set(ids).size === ids.length);
  check("file vide à la fin", S.etat.enAttente === 0, String(S.etat.enAttente));
  await S.charger();
  check("après relecture : 4 écritures, pas de doublon", S.etat.ecritures.length === 4, String(S.etat.ecritures.length));
  check("marqué à jour après relecture", S.etat.aJour === true && !!S.etat.derniereSynchro);
  enLigne = false; await S.charger();
  check("coupure : chiffres gardés", S.etat.ecritures.length === 4);
  check("coupure : marqué pas à jour", S.etat.aJour === false);
  check("aucun essai envoyé au vrai classeur", !serveur.Ecritures.concat(serveur.Operations).some(e => /^essai/.test(e.id)));
  S.effacerEssais(); check("essais effacés de l'appareil", S.essaisPresents() === 0 && store["compta_eglise_cache_v1"] === undefined);
  console.log(res.join("\n"));
})();
