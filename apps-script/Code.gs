/**
 * Script Google Apps Script à coller dans le Google Sheets de l'église
 * (Extensions > Apps Script). Il reçoit les saisies de l'appli et les ajoute
 * au classeur. Il ne modifie ni ne supprime jamais une ligne existante.
 *
 * Les clés protègent l'accès (Paramètres du projet > Propriétés du script) :
 *   CLE_SAISIE  : donnée à la seule personne qui saisit.
 *   CLE_LECTURE : donnée aux membres de l'équipe qui consultent.
 *   CLE_ADJOINT : facultative. Donnée à un adjoint qui saisit (billetage, dépenses,
 *                 mouvements, dons).
 * Seule la clé de saisie reçoit les salaires, cotisations et soutiens par personne.
 * Les clés de lecture et adjoint ne les reçoivent pas : leurs soldes de caisse et de
 * banque restent justes, ces opérations leur arrivant regroupées par jour sous
 * « Opérations réservées ».
 */

var FEUILLES = {
  Ecritures: ["id", "date", "libelle", "debit", "credit", "montant", "ref", "type", "mode", "categorie", "beneficiaire", "piece", "nature", "annule", "saisi_le"],
  Operations: ["id", "date", "type", "donnees", "saisi_le"],
  Parametres: ["cle", "valeur", "saisi_le"]
};

// L'appli n'utilise que POST. Une adresse ouverte dans un navigateur ne lit rien :
// ainsi aucune clé ne se retrouve dans une adresse ou un historique.
function doGet(e) {
  return repondre({ ok: false, erreur: "Adresse réservée à l'appli de comptabilité" });
}

function doPost(e) {
  var corps = {};
  try { corps = JSON.parse(e.postData.contents); } catch (err) { return repondre({ ok: false, erreur: "Requête illisible" }); }
  return repondre(executer(corps));
}

// Une erreur du classeur revient à l'appli en clair, au lieu d'une page d'erreur Google.
function executer(req) {
  try { return traiter(req); } catch (err) { return { ok: false, erreur: String(err && err.message || err) }; }
}

function traiter(req) {
  var props = PropertiesService.getScriptProperties();
  var cleSaisie = props.getProperty("CLE_SAISIE");
  var cleLecture = props.getProperty("CLE_LECTURE");
  if (!cleSaisie || !cleLecture) return { ok: false, erreur: "Clés non configurées dans le script" };

  var cleAdjoint = props.getProperty("CLE_ADJOINT");
  var role = null;
  if (req.cle && req.cle === cleSaisie) role = "saisie";
  else if (req.cle && req.cle === cleLecture) role = "lecture";
  else if (req.cle && cleAdjoint && req.cle === cleAdjoint) role = "adjoint";
  if (!role) return { ok: false, erreur: "Clé d'accès incorrecte" };

  if (req.action === "lire") return { ok: true, role: role, donnees: role === "saisie" ? lireTout() : lireSansReserves() };
  if (req.action === "ajouter") {
    if (role === "lecture") return { ok: false, erreur: "Cette clé ne permet que la lecture" };
    if (role === "adjoint") { var refus = refusAdjoint(req.lots || []); if (refus) return { ok: false, refuse: true, erreur: refus }; }
    return ajouter(req.lots || []);
  }
  return { ok: false, erreur: "Action inconnue" };
}

// Le classeur de l'église. D'après la documentation Google, getActiveSpreadsheet()
// n'est pas disponible quand le script tourne comme application web : « installer »
// note donc l'identifiant du classeur, et l'appli l'ouvre par cet identifiant.
var classeurOuvert = null;
function classeur() {
  if (classeurOuvert) return classeurOuvert;
  var id = PropertiesService.getScriptProperties().getProperty("ID_CLASSEUR");
  classeurOuvert = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!classeurOuvert) throw new Error("Classeur non relié : dans Apps Script, lancez la fonction installer.");
  return classeurOuvert;
}

// Toutes les cases sont du texte brut, sauf les montants : Google ne transforme
// ainsi ni une date (« 2027-01-03 » resterait sinon une date locale, qui peut
// reculer d'un jour selon le fuseau), ni un numéro de pièce comme « 001 ».
function formats(nom) {
  return FEUILLES[nom].map(function (h) { return h === "montant" ? "0" : "@"; });
}

function feuille(nom) {
  var ss = classeur();
  var f = ss.getSheetByName(nom);
  if (!f) {
    f = ss.insertSheet(nom);
    f.appendRow(FEUILLES[nom]);
    f.setFrozenRows(1);
  }
  return f;
}

function lireFeuille(nom) {
  var f = feuille(nom);
  var fuseau = classeur().getSpreadsheetTimeZone();
  var valeurs = f.getDataRange().getValues();
  var entetes = valeurs.shift();
  return valeurs.map(function (ligne) {
    var o = {};
    entetes.forEach(function (h, i) {
      var v = ligne[i];
      // Une case déjà changée en date par Google (ancienne ligne, saisie à la main)
      // est relue dans le fuseau du classeur : le jour reste celui qui a été saisi.
      if (v instanceof Date) v = h === "saisi_le" ? v.toISOString() : Utilities.formatDate(v, fuseau, "yyyy-MM-dd");
      o[h] = v;
    });
    return o;
  });
}

function lireTout() {
  return { Ecritures: lireFeuille("Ecritures"), Operations: lireFeuille("Operations"), Parametres: lireFeuille("Parametres") };
}

// ---------- Clés de lecture et adjoint : sans les salaires ----------
// Comptes des salaires, cotisations, impôt sur salaires et soutiens par personne. Une opération
// dont une écriture touche l'un d'eux est « réservée » : elle n'est jamais envoyée à l'adjoint.
var COMPTES_RESERVES = { "6611": 1, "664": 1, "6618": 1, "422": 1, "431": 1, "447": 1, "6522": 1, "6523": 1, "4719": 1, "6619": 1 };
var TYPES_INTERDITS_ADJOINT = { salaire: 1, parametres: 1, ouverture: 1, ouverture_part: 1, ecriture_libre: 1 };
var CLES_PARAMETRES_RESERVEES = ["pasteurs", "soutiens", "sansRetenues", "assurancesDroits"];
// Regroupement : les charges réservées vont sur 6619, les dettes réservées (salaires dus,
// cotisations, ITS) sur 4719 ; la caisse, la banque, l'épargne et le compte à part gardent leur compte.
function compteRegroupe(c) {
  c = String(c);
  if (c === "422" || c === "431" || c === "447" || c === "4719") return "4719";
  if (COMPTES_RESERVES[c]) return "6619";
  return c;
}

// Écriture de salaire, cotisation, impôt sur salaires ou soutien de fin de mois (versé à une personne).
function estReservee(e) { return !!(COMPTES_RESERVES[String(e.debit)] || COMPTES_RESERVES[String(e.credit)] || String(e.mode) === "fin_de_mois"); }

function lireSansReserves() {
  var tout = lireTout();
  var reserves = {};
  tout.Ecritures.forEach(function (e) { if (estReservee(e)) reserves[String(e.ref)] = true; });
  tout.Operations.forEach(function (o) { if (o.type === "salaire") reserves[String(o.id)] = true; });
  // Les opérations réservées sont regroupées par jour et par compte : soldes, résultat et dettes
  // restent justes, mais ni les noms, ni le détail par personne ne sont envoyés.
  var parJour = {};
  var ecritures = [];
  tout.Ecritures.forEach(function (e) {
    if (!reserves[String(e.ref)]) { ecritures.push(e); return; }
    var m = Number(e.montant) || 0, d = String(e.date), j = parJour[d] = parJour[d] || {};
    var cd = compteRegroupe(e.debit), cc = compteRegroupe(e.credit);
    j[cd] = (j[cd] || 0) + m; j[cc] = (j[cc] || 0) - m;
  });
  Object.keys(parJour).sort().forEach(function (d) {
    var j = parJour[d], deb = [], cre = [];
    Object.keys(j).sort().forEach(function (c) { if (j[c] > 0) deb.push([c, j[c]]); else if (j[c] < 0) cre.push([c, -j[c]]); });
    var a = 0, b = 0;
    while (a < deb.length && b < cre.length) {
      var m = Math.min(deb[a][1], cre[b][1]);
      ecritures.push({ id: "RES-" + d + "-" + deb[a][0] + "-" + cre[b][0], date: d, libelle: "Salaires et soutiens (détail non affiché)",
        debit: deb[a][0], credit: cre[b][0], montant: m, ref: "RESERVE", type: "reserve",
        mode: "", categorie: "", beneficiaire: "", piece: "", nature: "", annule: "", saisi_le: "" });
      deb[a][1] -= m; cre[b][1] -= m;
      if (!deb[a][1]) a++;
      if (!cre[b][1]) b++;
    }
  });
  var operations = [];
  tout.Operations.forEach(function (o) {
    if (reserves[String(o.id)]) return;
    if (o.type === "parametres") {
      var d = {}; try { d = typeof o.donnees === "string" ? JSON.parse(o.donnees) : (o.donnees || {}); } catch (err) { d = {}; }
      CLES_PARAMETRES_RESERVEES.forEach(function (k) { delete d[k]; });
      o.donnees = JSON.stringify(d);
    }
    operations.push(o);
  });
  return { Ecritures: ecritures, Operations: operations, Parametres: [] };
}

// Ce que la clé adjoint ne peut pas envoyer. Renvoie le motif du refus, ou "".
function refusAdjoint(lots) {
  var ids = {};
  lots.forEach(function (lot) { if (lot.feuille === "Operations") (lot.lignes || []).forEach(function (o) { ids[String(o.id)] = true; }); });
  var motif = "";
  lots.forEach(function (lot) {
    if (motif) return;
    if (lot.feuille !== "Operations" && lot.feuille !== "Ecritures") { motif = "La clé adjoint n'écrit que des opérations."; return; }
    (lot.lignes || []).forEach(function (l) {
      if (motif) return;
      if (lot.feuille === "Operations" && TYPES_INTERDITS_ADJOINT[l.type]) motif = "La clé adjoint ne permet ni salaires, ni paramètres, ni soldes de départ, ni écritures libres.";
      if (lot.feuille === "Ecritures") {
        if (estReservee(l)) motif = "La clé adjoint ne permet ni salaires, ni cotisations, ni soutiens par personne.";
        else if (!ids[String(l.ref)]) motif = "Écriture sans son opération : refusée.";
        else if (String(l.type) === "libre") motif = "La clé adjoint ne permet pas les écritures libres.";
      }
    });
  });
  return motif;
}

// lots = [{ feuille: "Ecritures", lignes: [ {...}, ... ] }, ...]
// Une ligne dont l'id existe déjà est ignorée : un envoi répété ne crée pas de doublon.
function ajouter(lots) {
  var verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    var ajoutees = 0, ignorees = 0;
    var maintenant = new Date().toISOString();
    lots.forEach(function (lot) {
      if (!FEUILLES[lot.feuille]) return;
      var f = feuille(lot.feuille);
      var entetes = FEUILLES[lot.feuille];
      var colId = lot.feuille === "Parametres" ? null : 0;
      var existants = {};
      if (colId !== null && f.getLastRow() > 1) {
        f.getRange(2, 1, f.getLastRow() - 1, 1).getValues().forEach(function (r) { existants[r[0]] = true; });
      }
      var nouvelles = [];
      (lot.lignes || []).forEach(function (o) {
        if (colId !== null && existants[o.id]) { ignorees++; return; }
        o.saisi_le = maintenant;
        nouvelles.push(entetes.map(function (h) {
          var v = o[h];
          if (v === undefined || v === null) return "";
          return typeof v === "object" ? JSON.stringify(v) : v;
        }));
        if (colId !== null) existants[o.id] = true;
      });
      if (nouvelles.length) {
        var plage = f.getRange(f.getLastRow() + 1, 1, nouvelles.length, entetes.length);
        var fmt = formats(lot.feuille);
        plage.setNumberFormats(nouvelles.map(function () { return fmt; }));
        plage.setValues(nouvelles.map(function (r) { return r.map(function (v, i) { return fmt[i] === "@" && typeof v !== "string" ? String(v) : v; }); }));
        ajoutees += nouvelles.length;
      }
    });
    return { ok: true, ajoutees: ajoutees, ignorees: ignorees };
  } finally {
    verrou.releaseLock();
  }
}

function repondre(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * À lancer depuis l'éditeur, après avoir collé ce code (relancer n'efface rien) :
 * note le classeur, crée les feuilles manquantes, met les colonnes en texte brut
 * et protège les feuilles.
 */
function installer() {
  classeurOuvert = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty("ID_CLASSEUR", classeurOuvert.getId());
  Object.keys(FEUILLES).forEach(function (nom) {
    var f = feuille(nom);
    var fmt = formats(nom);
    // Seulement les lignes encore vides : les lignes déjà écrites ne sont pas touchées.
    var debut = Math.max(2, f.getLastRow() + 1);
    if (f.getMaxRows() >= debut) fmt.forEach(function (x, i) { f.getRange(debut, i + 1, f.getMaxRows() - debut + 1, 1).setNumberFormat(x); });
    var DESCRIPTION = "Écrite seulement par le script de l'appli";
    var deja = f.getProtections(SpreadsheetApp.ProtectionType.SHEET).filter(function (x) { return x.getDescription() === DESCRIPTION; });
    var p = deja.length ? deja[0] : f.protect().setDescription(DESCRIPTION);
    p.removeEditors(p.getEditors());
    if (p.canDomainEdit()) p.setDomainEdit(false);
  });
}
