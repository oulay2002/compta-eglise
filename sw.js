/*
 * Service worker de l'appli (mode hors connexion et installation).
 * Stratégie « réseau d'abord » : en ligne, l'appli charge toujours la dernière
 * version publiée ; la copie en cache ne sert que sans connexion.
 * À chaque publication, augmenter VERSION pour vider l'ancien cache.
 */
var VERSION = "2027.01.11";
var CACHE = "compta-eglise-" + VERSION;
var FICHIERS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/style.css",
  "./js/apparence.js",
  "./js/config.js",
  "./js/plan-comptes.js",
  "./js/compta.js",
  "./js/stockage.js",
  "./js/app.js",
  "./icons/calc-icon-192.png",
  "./icons/calc-icon-512.png",
  "./icons/calc-apple-touch-icon.png",
  "./icons/calc-icon-maskable-512.png",
  "./icons/calc-favicon-32.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FICHIERS.map(function (f) { return new Request(f, { cache: "reload" }); }));
  }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (k) { return k.indexOf("compta-eglise-") === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// La page demande d'activer tout de suite une nouvelle version.
self.addEventListener("message", function (e) {
  if (e.data === "activer") self.skipWaiting();
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  // Les appels au script Google (autre site, POST) ne passent jamais par le cache.
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req, { cache: "no-cache" }).then(function (rep) {
      if (rep && rep.ok) {
        var copie = rep.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copie); });
      }
      return rep;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) {
        return r || (req.mode === "navigate" ? caches.match("./index.html") : Response.error());
      });
    })
  );
});
