/*
 * Apparence (thème clair ou sombre, couleur principale), gardée sur cet appareil.
 * Chargé dans <head> pour éviter un éclair de la mauvaise couleur au démarrage.
 */
(function (root) {
  var CLE = "compta_eglise_apparence_v1";
  // Couleurs proposées : texte blanc lisible sur chacune (contraste ≥ 6:1), et une teinte claire pour le mode sombre.
  var COULEURS = [
    { code: "nuit",     nom: "Bleu nuit",     primaire: "#1f3a5f", accent: "#9cc2f0" },
    { code: "ad",       nom: "Bleu des Assemblées de Dieu", primaire: "#205BA8", accent: "#9cc2f0" },
    { code: "vert",     nom: "Vert",          primaire: "#1b6e4a", accent: "#8fd6b2" },
    { code: "bordeaux", nom: "Bordeaux",      primaire: "#7a1f2b", accent: "#f0a3ad" },
    { code: "violet",   nom: "Violet",        primaire: "#4b2a7a", accent: "#c3a8ec" }
  ];
  var THEMES = [["auto", "Automatique (comme le téléphone)"], ["clair", "Clair"], ["sombre", "Sombre"]];
  function lire() {
    var a = {};
    try { a = JSON.parse(localStorage.getItem(CLE) || "{}") || {}; } catch (e) { a = {}; }
    if (!THEMES.some(function (t) { return t[0] === a.theme; })) a.theme = "auto";
    if (!COULEURS.some(function (c) { return c.code === a.couleur; })) a.couleur = "nuit";
    return a;
  }
  var mq = root.matchMedia ? root.matchMedia("(prefers-color-scheme: dark)") : null;
  function appliquer(a) {
    a = a || lire();
    var c = COULEURS.filter(function (x) { return x.code === a.couleur; })[0];
    var sombre = a.theme === "sombre" || (a.theme === "auto" && mq && mq.matches);
    var d = document.documentElement;
    d.setAttribute("data-theme", sombre ? "sombre" : "clair");
    d.style.setProperty("--primaire", c.primaire);
    d.style.setProperty("--accent", sombre ? c.accent : c.primaire);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", c.primaire);
  }
  function enregistrer(a) {
    try { localStorage.setItem(CLE, JSON.stringify({ theme: a.theme, couleur: a.couleur })); } catch (e) {}
    appliquer(a);
  }
  if (mq) { var suivre = function () { if (lire().theme === "auto") appliquer(); }; if (mq.addEventListener) mq.addEventListener("change", suivre); else if (mq.addListener) mq.addListener(suivre); }
  root.APPARENCE = { lire: lire, appliquer: appliquer, enregistrer: enregistrer, COULEURS: COULEURS, THEMES: THEMES };
  appliquer();
})(this);
