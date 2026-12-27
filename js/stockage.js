/*
 * Stockage : Google Sheets de l'église (via le script) avec une file d'attente
 * locale quand internet coupe. Sans adresse de script, mode essai local.
 */
(function () {
  // Chaque église entre elle-même, une fois par appareil (écran Accès), le nom de
  // l'église, l'adresse de son script Google et sa clé. Rien de cela n'est dans le
  // code publié.
  // Les données du mode essai et celles de chaque classeur sont rangées sous des
  // noms différents : un essai, ou les saisies d'un classeur, ne partent jamais
  // vers un autre classeur et ne se mélangent pas à ses chiffres. Changer
  // d'adresse recharge la page avec les noms du nouveau classeur.
  var CLE_CONNEXION = "compta_eglise_connexion_v2";
  var FORME_URL = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/;
  var ESSAI = { cache: "compta_eglise_cache_v1", file: "compta_eglise_file_v1", acces: "compta_eglise_cle_v1", synchro: "compta_eglise_synchro_v1", role: "compta_eglise_role_v1", logo: "compta_eglise_logo_v1" };
  function empreinte(t) { var h = 5381; for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); }
  function lireConnexion() { try { var v = localStorage.getItem(CLE_CONNEXION); return v ? JSON.parse(v) : {}; } catch (e) { return {}; } }
  // Mode « sans Internet » : la vraie comptabilité, gardée seulement sur cet appareil, sous ses propres
  // noms (jamais mélangée aux essais, jamais effacée par « Effacer les essais »).
  var LOCAL = { cache: "compta_eglise_local_cache", file: "compta_eglise_local_file", acces: "compta_eglise_local_cle", synchro: "compta_eglise_local_synchro", role: "compta_eglise_local_role", logo: "compta_eglise_local_logo", refuses: "compta_eglise_local_refuses", sauvegarde: "compta_eglise_local_sauvegarde" };
  function nomsPour(url, local) {
    if (!url && local) return LOCAL;
    if (!url) return ESSAI;
    var pre = "compta_eglise_v2_" + empreinte(String(url)) + "_";
    return { cache: pre + "cache", file: pre + "file", acces: pre + "cle", synchro: pre + "synchro", role: pre + "role", logo: pre + "logo", refuses: pre + "refuses" };
  }
  var CONNEXION = lireConnexion();
  var URL_SCRIPT = CONNEXION.url || (window.CONFIG && window.CONFIG.urlScript) || "";
  var EN_LOCAL = !URL_SCRIPT && CONNEXION.local === true;
  var NOMS = nomsPour(URL_SCRIPT, EN_LOCAL);
  var CLE_CACHE = NOMS.cache;
  var CLE_FILE = NOMS.file;
  var CLE_ACCES = NOMS.acces;
  var CLE_SYNCHRO = NOMS.synchro;
  var CLE_ROLE = NOMS.role;
  var CLE_REFUSES = NOMS.refuses || "compta_eglise_refuses_v1";
  var envoiEnCours = null;

  function lireLocal(cle, defaut) {
    try { var v = localStorage.getItem(cle); return v ? JSON.parse(v) : defaut; } catch (e) { return defaut; }
  }
  function ecrireLocal(cle, v) { localStorage.setItem(cle, JSON.stringify(v)); }

  var etat = {
    ecritures: [], operations: [], role: null, enAttente: 0, refuses: lireLocal(CLE_REFUSES, []).length,
    derniereSynchro: lireLocal(CLE_SYNCHRO, null), erreur: null, aJour: false, horsLigne: false
  };
  function noterSynchro() { etat.derniereSynchro = new Date().toISOString(); etat.aJour = true; ecrireLocal(CLE_SYNCHRO, etat.derniereSynchro); }

  // Coupure réseau (fetch échoue) ou erreur renvoyée par le script ?
  function estCoupure(err) { return (typeof navigator !== "undefined" && navigator.onLine === false) || (err && err.name === "TypeError"); }

  function modeEssai() { return !URL_SCRIPT && !EN_LOCAL; }
  function modeLocal() { return EN_LOCAL; }
  function sansClasseur() { return !URL_SCRIPT; } // essai ou sans Internet : tout reste sur l'appareil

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
    return fetch(URL_SCRIPT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(corps)
    }).then(function (r) { return r.json(); });
  }

  function charger() {
    if (sansClasseur()) {
      var local = lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] });
      etat.role = "saisie";
      etat.ecritures = local.Ecritures.map(normaliser);
      etat.operations = local.Operations.map(normaliserOp);
      etat.enAttente = 0; etat.aJour = true;
      return Promise.resolve(etat);
    }
    return appel({ action: "lire" }).then(function (rep) {
      if (!rep.ok) throw new Error(rep.erreur || "Erreur du script");
      etat.role = rep.role; etat.erreur = null; etat.horsLigne = false;
      // Saisies refusées autrefois par la clé adjoint : avec la clé de saisie, elles repartent.
      var refuses = lireLocal(CLE_REFUSES, []);
      if (rep.role === "saisie" && refuses.length) { ecrireLocal(CLE_FILE, lireLocal(CLE_FILE, []).concat(refuses)); localStorage.removeItem(CLE_REFUSES); }
      etat.refuses = rep.role === "saisie" ? 0 : refuses.length;
      ecrireLocal(CLE_CACHE, rep.donnees);
      fusionner(rep.donnees);
      noterSynchro();
      return synchroniser().then(function () { return etat; });
    }).catch(function (err) {
      etat.horsLigne = estCoupure(err);
      etat.erreur = etat.horsLigne ? null : (err.message || String(err));
      etat.aJour = false;
      fusionner(lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] }));
      if (!etat.role) etat.role = lireLocal(CLE_ROLE, null);
      return etat;
    }).then(function (r) { if (etat.role) ecrireLocal(CLE_ROLE, etat.role); return r; });
  }

  // operation = { id, date, type, donnees }, ecritures = [ ... ]
  function enregistrer(operation, ecritures) {
    if (etat.role !== "saisie" && etat.role !== "adjoint") return Promise.reject(new Error("Cette clé ne permet que la lecture."));
    var lot = [{ feuille: "Operations", lignes: [operation] }, { feuille: "Ecritures", lignes: ecritures }];
    if (sansClasseur()) {
      var local = lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] });
      local.Operations.push(operation);
      local.Ecritures = local.Ecritures.concat(ecritures);
      try { ecrireLocal(CLE_CACHE, local); }
      catch (e) { return Promise.reject(new Error("Rien n'est enregistré : le stockage de cet appareil est plein. Faites une sauvegarde, puis libérez de la place sur l'appareil.")); }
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

  // Envoie la file d'attente, lot par lot, un seul envoi à la fois.
  // Un lot reçu deux fois est ignoré par le script (identifiants), et un lot
  // n'est retiré de la file que par son propre identifiant : rien n'est perdu.
  function idLot(lot) { return lot[0] && lot[0].lignes && lot[0].lignes[0] && lot[0].lignes[0].id; } // identifiant de l'opération

  function synchroniser() {
    if (sansClasseur()) return Promise.resolve(true);
    if (envoiEnCours) return envoiEnCours;
    envoiEnCours = envoyerSuivant().then(function (r) { envoiEnCours = null; return r; }, function (e) { envoiEnCours = null; throw e; });
    return envoiEnCours;
  }

  function envoyerSuivant() {
    var file = lireLocal(CLE_FILE, []);
    if (!file.length) { etat.enAttente = 0; return Promise.resolve(true); }
    var lot = file[0], id = idLot(lot);
    var envoi = lot.map(function (l) { return { feuille: l.feuille, lignes: l.lignes }; });
    return appel({ action: "ajouter", lots: envoi }).then(function (rep) {
      if (!rep.ok && rep.refuse) {
        // Refus définitif pour cette clé (clé adjoint) : la saisie sort de la file pour ne pas bloquer
        // les suivantes, et reste gardée sur l'appareil ; elle repartira avec la clé de saisie.
        ecrireLocal(CLE_REFUSES, lireLocal(CLE_REFUSES, []).concat([lot]));
        ecrireLocal(CLE_FILE, lireLocal(CLE_FILE, []).filter(function (x) { return idLot(x) !== id; }));
        etat.refuses = lireLocal(CLE_REFUSES, []).length;
        etat.erreur = "Saisie refusée par cette clé : " + rep.erreur + " Elle reste gardée sur cet appareil.";
        fusionner(lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] })); // elle sort aussi de l'affichage
        return envoyerSuivant();
      }
      if (!rep.ok) throw new Error(rep.erreur || "Erreur du script");
      var cache = lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] });
      envoi.forEach(function (l) { cache[l.feuille] = (cache[l.feuille] || []).concat(l.lignes); });
      ecrireLocal(CLE_CACHE, cache);
      var reste = lireLocal(CLE_FILE, []).filter(function (x) { return idLot(x) !== id; });
      ecrireLocal(CLE_FILE, reste);
      etat.enAttente = reste.length; etat.erreur = null; etat.horsLigne = false; noterSynchro();
      return envoyerSuivant();
    }).catch(function (err) {
      etat.horsLigne = estCoupure(err);
      etat.erreur = etat.horsLigne ? null : "Envoi refusé ou en erreur : " + (err.message || err) + ". La saisie est gardée sur l'appareil.";
      etat.enAttente = lireLocal(CLE_FILE, []).length;
      etat.aJour = false;
      return false;
    });
  }

  // Nom de l'église, adresse du script et clé, gardés sur cet appareil.
  // Renvoie un message d'erreur, ou "" si tout est enregistré (la page doit alors être rechargée).
  function enregistrerConnexion(nom, url, cle) {
    nom = String(nom || "").trim(); url = String(url || "").trim(); cle = String(cle || "").trim();
    if (url && !FORME_URL.test(url)) return "Adresse refusée : elle doit avoir la forme https://script.google.com/macros/s/…/exec (copiez-la depuis Déployer > Gérer les déploiements, dans le script Google).";
    if (url && !cle && !lireLocal(nomsPour(url).acces, "")) return "Entrez aussi la clé d'accès (saisie, adjoint ou lecture).";
    // Sans adresse, un appareil en mode sans Internet y reste (ses données ne sont pas des essais).
    var c = { nom: nom, url: url }; if (!url && EN_LOCAL) c.local = true;
    localStorage.setItem(CLE_CONNEXION, JSON.stringify(c));
    if (url && cle) { var n = nomsPour(url); if (lireLocal(n.acces, "") !== cle) oublierDonnees(n); ecrireLocal(n.acces, cle); localStorage.removeItem(n.role); }
    return "";
  }
  function connexion() { return { nom: CONNEXION.nom || "", url: URL_SCRIPT }; }
  function definirCle(cle) { if (URL_SCRIPT && lireLocal(CLE_ACCES, "") !== cle) oublierDonnees(NOMS); ecrireLocal(CLE_ACCES, cle); localStorage.removeItem(CLE_ROLE); }
  // Nouvelle clé : l'appareil oublie la copie du classeur qu'il gardait (une clé adjoint ne doit pas
  // voir ce qu'une clé de saisie avait reçu). La file des saisies pas encore envoyées est gardée.
  function oublierDonnees(n) {
    try { localStorage.removeItem(n.cache); localStorage.removeItem(n.synchro); localStorage.removeItem("compta_eglise_moyen_salaire_v1"); } catch (e) {}
    if (n === NOMS) { etat.ecritures = []; etat.operations = []; fusionner({ Ecritures: [], Operations: [] }); }
  }
  function aUneCle() { return EN_LOCAL || !!lireLocal(CLE_ACCES, ""); }
  // Nombre d'opérations gardées en mode sans Internet sur cet appareil (vu depuis un autre mode).
  function donneesSansInternet() { var c = lireLocal(LOCAL.cache, null); return c ? (c.Operations || []).length : 0; }
  function quitterSansInternet(nom) { localStorage.setItem(CLE_CONNEXION, JSON.stringify({ nom: String(nom || "").trim(), url: "" })); }
  // Logo de l'église : gardé sur cet appareil seulement, pour ce classeur. Jamais envoyé.
  function logo() { try { return localStorage.getItem(NOMS.logo) || ""; } catch (e) { return ""; } }
  function enregistrerLogo(dataUrl) {
    try { if (dataUrl) localStorage.setItem(NOMS.logo, dataUrl); else localStorage.removeItem(NOMS.logo); return ""; }
    catch (e) { return "Image trop lourde pour cet appareil : choisissez une image plus petite."; }
  }

  // Saisies d'essai restées sur cet appareil alors que l'appli est branchée au vrai classeur.
  function essaisPresents() {
    if (modeEssai()) return 0;
    var c = lireLocal(ESSAI.cache, null);
    return c ? (c.Operations || []).length : 0;
  }
  function effacerEssais() { [ESSAI.cache, ESSAI.file, ESSAI.synchro, ESSAI.role].forEach(function (k) { localStorage.removeItem(k); }); }

  var MARQUE = "comptabilite-eglise";
  function exporterSauvegarde() {
    return JSON.stringify({ appli: MARQUE, format: 1, mode: EN_LOCAL ? "sans_internet" : URL_SCRIPT ? "classeur" : "essai", nom: CONNEXION.nom || "",
      exporte_le: new Date().toISOString(), Ecritures: etat.ecritures, Operations: etat.operations }, null, 1);
  }
  var CLE_SAUVEGARDE = NOMS.sauvegarde || (NOMS.cache + "_sauvegarde");
  function noterSauvegarde() { ecrireLocal(CLE_SAUVEGARDE, { le: new Date().toISOString(), operations: etat.operations.length }); }
  function derniereSauvegarde() { return lireLocal(CLE_SAUVEGARDE, null); }

  // Relire une sauvegarde (mode sans Internet seulement). Tout est contrôlé avant d'écrire quoi que ce soit ;
  // rien n'est remplacé : seules les écritures et opérations absentes de l'appareil sont ajoutées (même
  // identifiant = même saisie), donc recharger deux fois le même fichier n'ajoute rien.
  function analyserSauvegarde(texte) {
    var d;
    try { d = JSON.parse(texte); } catch (e) { return { erreur: "Ce fichier n'est pas une sauvegarde lisible (il est abîmé ou ce n'est pas un fichier .json de l'appli)." }; }
    if (!d || typeof d !== "object" || !Array.isArray(d.Ecritures) || !Array.isArray(d.Operations)) return { erreur: "Ce fichier ne vient pas de l'appli Comptabilité Église." };
    if (d.appli !== undefined && d.appli !== MARQUE) return { erreur: "Ce fichier vient d'une autre appli." };
    if (!d.Operations.length && !d.Ecritures.length) return { erreur: "Cette sauvegarde est vide." };
    var dateOk = /^\d{4}-\d{2}-\d{2}$/, idsOp = {}, idsE = {}, pb = "";
    d.Operations.forEach(function (o, i) {
      if (pb) return;
      if (!o || typeof o.id !== "string" || !o.id || !dateOk.test(String(o.date)) || typeof o.type !== "string") pb = "opération n° " + (i + 1) + " incomplète";
      else idsOp[o.id] = true;
    });
    d.Ecritures.forEach(function (e, i) {
      if (pb) return;
      var m = Number(e && e.montant);
      if (!e || typeof e.id !== "string" || !e.id || !dateOk.test(String(e.date)) || !String(e.debit || "") || !String(e.credit || "") || !isFinite(m) || m < 0 || Math.round(m) !== m) pb = "écriture n° " + (i + 1) + " incomplète";
      else idsE[e.id] = true;
    });
    if (pb) return { erreur: "Sauvegarde refusée, rien n'est écrit : " + pb + ". Le fichier est peut-être abîmé." };
    var local = lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] }), dejaE = {}, dejaO = {};
    local.Ecritures.forEach(function (e) { dejaE[e.id] = true; }); local.Operations.forEach(function (o) { dejaO[o.id] = true; });
    var vusE = {}, vusO = {};
    var nouvE = d.Ecritures.filter(function (e) { if (dejaE[e.id] || vusE[e.id]) return false; vusE[e.id] = true; return true; });
    var nouvO = d.Operations.filter(function (o) { if (dejaO[o.id] || vusO[o.id]) return false; vusO[o.id] = true; return true; });
    var dates = d.Ecritures.map(function (e) { return e.date; }).sort();
    return {
      resume: { nom: typeof d.nom === "string" ? d.nom.slice(0, 120) : "", exporteLe: typeof d.exporte_le === "string" && /^\d{4}-\d{2}-\d{2}T/.test(d.exporte_le) ? d.exporte_le : "", mode: d.mode || "", operations: d.Operations.length, ecritures: d.Ecritures.length,
        du: dates[0] || "", au: dates[dates.length - 1] || "", nouvellesOperations: nouvO.length, nouvellesEcritures: nouvE.length,
        dejaSurAppareil: local.Operations.length },
      appliquer: function () {
        if (!EN_LOCAL) throw new Error("Une sauvegarde ne se recharge qu'en mode sans Internet.");
        var l = lireLocal(CLE_CACHE, { Ecritures: [], Operations: [] });
        l.Operations = l.Operations.concat(nouvO.map(function (o) { return Object.assign({}, o); }));
        l.Ecritures = l.Ecritures.concat(nouvE.map(function (e) { return Object.assign({}, e, { montant: Number(e.montant) }); }));
        try { ecrireLocal(CLE_CACHE, l); } catch (e) { throw new Error("Rien n'est rechargé : le stockage de cet appareil est plein."); }
        etat.operations = l.Operations.map(normaliserOp); etat.ecritures = l.Ecritures.map(normaliser);
        etat.ecritures.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
        return { operations: nouvO.length, ecritures: nouvE.length };
      }
    };
  }

  // Demande au navigateur de ne pas effacer les données de l'appli quand l'appareil manque de place.
  function protegerStockage() {
    try { if (navigator.storage && navigator.storage.persist) return navigator.storage.persist(); } catch (e) {}
    return Promise.resolve(false);
  }
  function stockageProtege() {
    try { if (navigator.storage && navigator.storage.persisted) return navigator.storage.persisted(); } catch (e) {}
    return Promise.resolve(false);
  }
  function passerSansInternet(nom) {
    localStorage.setItem(CLE_CONNEXION, JSON.stringify({ nom: String(nom || "").trim(), url: "", local: true }));
  }

  window.STOCKAGE = {
    etat: etat, charger: charger, enregistrer: enregistrer, synchroniser: synchroniser,
    definirCle: definirCle, aUneCle: aUneCle, modeEssai: modeEssai, modeLocal: modeLocal, exporterSauvegarde: exporterSauvegarde,
    noterSauvegarde: noterSauvegarde, derniereSauvegarde: derniereSauvegarde, analyserSauvegarde: analyserSauvegarde,
    protegerStockage: protegerStockage, donneesSansInternet: donneesSansInternet, quitterSansInternet: quitterSansInternet, stockageProtege: stockageProtege, passerSansInternet: passerSansInternet,
    essaisPresents: essaisPresents, effacerEssais: effacerEssais,
    enregistrerConnexion: enregistrerConnexion, connexion: connexion, logo: logo, enregistrerLogo: enregistrerLogo
  };
})();
