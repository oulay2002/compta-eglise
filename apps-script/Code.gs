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
