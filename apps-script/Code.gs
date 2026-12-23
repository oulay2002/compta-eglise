/**
 * Script Google Apps Script à coller dans le Google Sheets de l'église
 * (Extensions > Apps Script). Il reçoit les saisies de l'appli et les ajoute
 * au classeur. Il ne modifie ni ne supprime jamais une ligne existante.
 *
 * Deux clés protègent l'accès (Paramètres du projet > Propriétés du script) :
 *   CLE_SAISIE  : donnée à la seule personne qui saisit.
 *   CLE_LECTURE : donnée aux membres de l'équipe qui consultent.
 */

var FEUILLES = {
  Ecritures: ["id", "date", "libelle", "debit", "credit", "montant", "ref", "type", "mode", "categorie", "beneficiaire", "piece", "nature", "annule", "saisi_le"],
  Operations: ["id", "date", "type", "donnees", "saisi_le"],
  Parametres: ["cle", "valeur", "saisi_le"]
};

function doGet(e) {
  return repondre(traiter(e.parameter || {}));
}

function doPost(e) {
  var corps = {};
  try { corps = JSON.parse(e.postData.contents); } catch (err) { return repondre({ ok: false, erreur: "Requête illisible" }); }
  return repondre(traiter(corps));
}

function traiter(req) {
  var props = PropertiesService.getScriptProperties();
  var cleSaisie = props.getProperty("CLE_SAISIE");
  var cleLecture = props.getProperty("CLE_LECTURE");
  if (!cleSaisie || !cleLecture) return { ok: false, erreur: "Clés non configurées dans le script" };

  var role = null;
  if (req.cle && req.cle === cleSaisie) role = "saisie";
  else if (req.cle && req.cle === cleLecture) role = "lecture";
  if (!role) return { ok: false, erreur: "Clé d'accès incorrecte" };

  if (req.action === "lire") return { ok: true, role: role, donnees: lireTout() };
  if (req.action === "ajouter") {
    if (role !== "saisie") return { ok: false, erreur: "Cette clé ne permet que la lecture" };
    return ajouter(req.lots || []);
  }
  return { ok: false, erreur: "Action inconnue" };
}

function feuille(nom) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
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
  var valeurs = f.getDataRange().getValues();
  var entetes = valeurs.shift();
  return valeurs.map(function (ligne) {
    var o = {};
    entetes.forEach(function (h, i) { o[h] = ligne[i]; });
    if (o.date instanceof Date) o.date = Utilities.formatDate(o.date, "GMT", "yyyy-MM-dd");
    return o;
  });
}

function lireTout() {
  return { Ecritures: lireFeuille("Ecritures"), Operations: lireFeuille("Operations"), Parametres: lireFeuille("Parametres") };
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
        plage.setValues(nouvelles);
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

/** À lancer une fois depuis l'éditeur : crée les feuilles et les protège. */
function installer() {
  Object.keys(FEUILLES).forEach(function (nom) {
    var f = feuille(nom);
    var p = f.protect().setDescription("Écrite seulement par le script de l'appli");
    p.removeEditors(p.getEditors());
    if (p.canDomainEdit()) p.setDomainEdit(false);
  });
}
