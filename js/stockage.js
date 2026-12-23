/*
 * Stockage : Google Sheets de l'église (via le script) avec une file d'attente
 * locale quand internet coupe. Sans adresse de script, mode essai local.
 */
(function () {
  var CLE_CACHE = "compta_eglise_cache_v1";
  var CLE_FILE = "compta_eglise_file_v1";
  var CLE_ACCES = "compta_eglise_cle_v1";

  function lireLocal(cle, defaut) {
    try { var v = localStorage.getItem(cle); return v ? JSON.parse(v) : defaut; } catch (e) { return defaut; }
  }
  function ecrireLocal(cle, v) { localStorage.setItem(cle, JSON.stringify(v)); }

  var etat = {
    ecritures: [], operations: [], role: null, enAttente: 0, derniereSynchro: null, erreur: null
  };

  function modeEssai() { return !window.CONFIG.urlScript; }

  function normaliser(e) {
    ["debit", "credit", "id", "ref", "type", "mode", "categorie", "nature", "annule"].forEach(function (k) {
      if (e[k] !== undefined && e[k] !== null) e[k] = String(e[k]);
    });
    e.montant = Math.round(Number(e.montant) || 0);
    if (e.date && typeof e.date !== "string") e.date = new Date(e.date).toISOString().slice(0, 10);
    e.date = String(e.date).slice(0, 10);
    return e;
  }
  function normaliserOp(o) {
    o.id = String(o.id); o.date = String(o.date).slice(0, 10); o.type = String(o.type);
    if (typeof o.donnees === "string") { try { o.donnees = JSON.parse(o.donnees); } catch (e) { o.donnees = {}; } }
    return o;
  }

  function fusionner(distant) {
    var file = lireLocal(CLE_FILE, []);
    var ec = (distant.Ecritures || []).map(normaliser);
    var op = (distant.Operations || []).map(normaliserOp);
    var vusE = {}, vusO = {};
    ec.forEach(function (e) { vusE[e.id] = true; });
    op.forEach(function (o) { vusO[o.id] = true; });
    file.forEach(function (lot) {
      lot.forEach(function (l) {
        if (l.feuille === "Ecritures") l.lignes.forEach(function (e) { if (!vusE[e.id]) { ec.push(normaliser(Object.assign({}, e))); vusE[e.id] = true; } });
        if (l.feuille === "Operations") l.lignes.forEach(function (o) { if (!vusO[o.id]) { op.push(normaliserOp(Object.assign({}, o))); vusO[o.id] = true; } });
      });
    });
    ec.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    etat.ecritures = ec; etat.operations = op; etat.enAttente = file.length;
  }

  function appel(corps) {
    var cle = lireLocal(CLE_ACCES, "");
    corps.cle = cle;
    return fetch(window.CONFIG.urlScript, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(corps)
    }).then(function (r) { return r.json(); });
  }

  function charger() {
    if (modeEssai()) {
      var local = lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] });
      etat.role = "saisie";
      etat.ecritures = local.Ecritures.map(normaliser);
      etat.operations = local.Operations.map(normaliserOp);
      etat.enAttente = 0;
      return Promise.resolve(etat);
    }
    return appel({ action: "lire" }).then(function (rep) {
      if (!rep.ok) throw new Error(rep.erreur || "Erreur du script");
      etat.role = rep.role; etat.erreur = null;
      ecrireLocal(CLE_CACHE, rep.donnees);
      fusionner(rep.donnees);
      etat.derniereSynchro = new Date();
      return synchroniser().then(function () { return etat; });
    }).catch(function (err) {
      etat.erreur = err.message || String(err);
      fusionner(lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] }));
      if (!etat.role) etat.role = lireLocal("compta_eglise_role_v1", null);
      return etat;
    }).then(function (r) { if (etat.role) ecrireLocal("compta_eglise_role_v1", etat.role); return r; });
  }

  // operation = { id, date, type, donnees }, ecritures = [ ... ]
  function enregistrer(operation, ecritures) {
    if (etat.role !== "saisie") return Promise.reject(new Error("Cette clé ne permet que la lecture."));
    var lot = [{ feuille: "Operations", lignes: [operation] }, { feuille: "Ecritures", lignes: ecritures }];
    if (modeEssai()) {
      var local = lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] });
      local.Operations.push(operation);
      local.Ecritures = local.Ecritures.concat(ecritures);
      ecrireLocal(CLE_CACHE, local);
      etat.operations.push(normaliserOp(Object.assign({}, operation)));
      ecritures.forEach(function (e) { etat.ecritures.push(normaliser(Object.assign({}, e))); });
      etat.ecritures.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
      return Promise.resolve(true);
    }
    var file = lireLocal(CLE_FILE, []);
    file.push(lot);
    ecrireLocal(CLE_FILE, file);
    fusionner(lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] }));
    return synchroniser();
  }

  // Envoie la file d'attente, lot par lot. Un lot déjà reçu est ignoré par le script.
  function synchroniser() {
    if (modeEssai()) return Promise.resolve(true);
    var file = lireLocal(CLE_FILE, []);
    if (!file.length) { etat.enAttente = 0; return Promise.resolve(true); }
    var lot = file[0];
    return appel({ action: "ajouter", lots: lot }).then(function (rep) {
      if (!rep.ok) throw new Error(rep.erreur || "Erreur du script");
      var cache = lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] });
      lot.forEach(function (l) { cache[l.feuille] = (cache[l.feuille] || []).concat(l.lignes); });
      ecrireLocal(CLE_CACHE, cache);
      file.shift(); ecrireLocal(CLE_FILE, file);
      etat.enAttente = file.length; etat.erreur = null; etat.derniereSynchro = new Date();
      return synchroniser();
    }).catch(function (err) {
      etat.erreur = "Hors connexion ou erreur : " + (err.message || err) + ". La saisie est gardée sur l'appareil et sera envoyée plus tard.";
      etat.enAttente = lireLocal(CLE_FILE, []).length;
      return false;
    });
  }

  function definirCle(cle) { ecrireLocal(CLE_ACCES, cle); localStorage.removeItem("compta_eglise_role_v1"); }
  function aUneCle() { return !!lireLocal(CLE_ACCES, ""); }

  function exporterSauvegarde() {
    return JSON.stringify({ exporte_le: new Date().toISOString(), Ecritures: etat.ecritures, Operations: etat.operations }, null, 1);
  }

  window.STOCKAGE = {
    etat: etat, charger: charger, enregistrer: enregistrer, synchroniser: synchroniser,
    definirCle: definirCle, aUneCle: aUneCle, modeEssai: modeEssai, exporterSauvegarde: exporterSauvegarde
  };
})();
