/* Écrans de l'appli. */
(function () {
  var S = window.STOCKAGE, C = window.COMPTA, P = window.PLAN;
  var contenu = document.getElementById("contenu");
  var ecranActuel = "accueil";
  // Version du code réellement chargé sur cet appareil (la même que VERSION dans sw.js, vérifié par
  // les tests) : un appareil resté sur une ancienne copie affiche donc l'ancien numéro.
  var VERSION_APPLI = "2027.01.20";

  // ---------- Outils ----------
  function esc(s) { return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(n) { return (Math.round(n || 0)).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ") + " F"; }
  function aujourdhui() { return new Date().toISOString().slice(0, 10); }
  function dateFr(d) { if (!d) return ""; var p = d.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ""; }
  function num(id) { return Math.round(Number(String(val(id)).replace(/\s/g, "").replace(",", ".")) || 0); }
  // Séparateur de milliers dans les cases de montant (attribut data-montant) : 80000 s'affiche 80 000.
  // La valeur lue reste un nombre entier : num() et les lectures retirent les espaces.
  function grouper(chiffres) { return chiffres.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
  function formaterCase(el, garderCurseur) {
    var v = String(el.value || ""), chiffres = v.replace(/\D/g, "");
    var f = grouper(chiffres);
    if (f === v) return;
    var pos = garderCurseur && el.selectionStart != null ? el.selectionStart : null, avant = 0;
    if (pos != null) avant = v.slice(0, pos).replace(/\D/g, "").length;
    el.value = f;
    if (pos != null) {
      var i = 0, n = 0;
      while (i < f.length && n < avant) { if (/\d/.test(f[i])) n++; i++; }
      try { el.setSelectionRange(i, i); } catch (e) {}
    }
  }
  function formaterMontants(racine) { Array.prototype.forEach.call((racine || document).querySelectorAll("input[data-montant]"), function (el) { if (el !== document.activeElement) formaterCase(el, false); }); }
  document.addEventListener("input", function (ev) { var el = ev.target; if (el && el.hasAttribute && el.hasAttribute("data-montant")) formaterCase(el, true); }, true);
  if (window.MutationObserver) new MutationObserver(function () { formaterMontants(document.getElementById("contenu")); }).observe(document.getElementById("contenu") || document.body, { childList: true, subtree: true });
  function peutSaisir() { return S.etat.role === "saisie" || S.etat.role === "adjoint"; }
  // Clé adjoint : saisit le dimanche, mais ne reçoit ni salaires, ni cotisations, ni soutiens par personne,
  // et ne change ni les paramètres ni les soldes de départ (le script le refuse aussi).
  function estAdjoint() { return S.etat.role === "adjoint"; }
  // Clés de lecture et adjoint : le script n'envoie ni salaires, ni cotisations, ni soutiens par personne.
  function sansSalaires() { return !S.modeEssai() && (S.etat.role === "adjoint" || S.etat.role === "lecture"); }
  function peutTout() { return S.etat.role === "saisie"; }
  var CATEGORIES_RESERVEES = { EPOUSES: 1, ETUD: 1 };
  var MOUVEMENTS_RESERVES = { paiement_cnps: 1, paiement_its: 1, reste_salaire_caisse: 1, reste_salaire_banque: 1 };
  function message(id, texte, genre) { var el = document.getElementById(id); if (el) { el.innerHTML = '<div class="message ' + (genre || "info") + '">' + esc(texte) + "</div>"; try { el.scrollIntoView({ block: "center" }); } catch (e) {} } }

  function parametres() {
    var p = null;
    S.etat.operations.forEach(function (o) { if (o.type === "parametres") p = o.donnees; });
    var d = P.defauts, r = {};
    Object.keys(d).forEach(function (k) { r[k] = d[k]; });
    var auj = new Date(); r.nomEglise = S.connexion().nom || window.CONFIG.nomEglise || "Église"; r.annee = auj.getFullYear() + (auj.getMonth() >= 9 ? 1 : 0); r.soutiens = ""; r.pasteurs = "";
    // Le nom enregistré dans Paramètres (dans le classeur, le même pour tous les appareils)
    // passe avant celui de l'écran Accès ; un nom vide ne remplace rien.
    if (p) Object.keys(p).forEach(function (k) { if (!(k === "nomEglise" && !String(p[k] || "").trim())) r[k] = p[k]; });
    // Réglages ajoutés en 2027.01.12 : si le dernier enregistrement vient d'un appareil encore à l'ancienne
    // version (qui ne les connaît pas), on garde ceux de l'enregistrement précédent au lieu de les perdre.
    ["compteAPartNom", "compteAPartPoches", "assurancesListe", "assurancesDroits", "sansRetenues"].forEach(function (k) {
      if (p && p[k] !== undefined) return;
      S.etat.operations.forEach(function (o) { if (o.type === "parametres" && o.donnees && o.donnees[k] !== undefined) r[k] = o.donnees[k]; });
    });
    r.compteAPartNom = String(r.compteAPartNom || "").trim();
    if (P.comptes["5381"]) P.comptes["5381"].libelle = r.compteAPartNom || "Compte à part (fonds mis de côté)";
    return r;
  }
  // Compte à part (par exemple « Microfinance ») : affiché seulement s'il a un nom dans Paramètres
  // ou s'il a déjà un solde ; une église qui n'en a pas besoin ne le voit nulle part.
  function compteAPart() {
    var nom = parametres().compteAPartNom, s = C.soldes(S.etat.ecritures)["5381"] || 0;
    var utilise = S.etat.ecritures.some(function (e) { return e.debit === "5381" || e.credit === "5381"; });
    return { actif: !!nom || utilise || s !== 0, nom: nom || "Compte à part" };
  }
  // Assurances (Paramètres) : liste « nom ; montant par personne ; durée », cases cochées sur chaque salarié ; durée en mois.
  var DUREES = [["mois", "mois", 1], ["trimestre", "trimestre", 3], ["semestre", "semestre", 6], ["an", "an", 12]];
  function moisDuree(d) { var x = DUREES.filter(function (y) { return y[0] === d; })[0]; return x ? x[2] : 0; }
  // Totaux : montant par pasteur × nombre de pasteurs cochés, regroupés par durée (jamais deux durées additionnées).
  function totauxAssurances(liste, nbCoches) {
    var parDuree = {}, sans = 0;
    liste.forEach(function (a) {
      var m = Math.round(Number(a[1]) || 0), n = nbCoches(a[0]); if (!m) return;
      if (!moisDuree(a[2])) { sans++; return; }
      var g = parDuree[a[2]] = parDuree[a[2]] || { lignes: [], total: 0 };
      g.lignes.push([a[0], m, n]); g.total += m * n;
    });
    var h = DUREES.filter(function (d) { return parDuree[d[0]]; }).map(function (d) {
      var g = parDuree[d[0]];
      return '<table class="assur-tot"><tr><th colspan="2">Montants par ' + d[1] + "</th></tr>" + g.lignes.map(function (x) { return "<tr><td>" + esc(x[0]) + " : " + fmt(x[1]) + " × " + x[2] + " personne" + (x[2] > 1 ? "s" : "") + '</td><td class="n">' + fmt(x[1] * x[2]) + "</td></tr>"; }).join("") +
        '<tr class="total"><td>Total par ' + d[1] + '</td><td class="n">' + fmt(g.total) + "</td></tr></table>";
    }).join("");
    if (sans) h += '<p class="petit">' + sans + " assurance(s) sans durée : non comptée(s).</p>";
    return h;
  }
  // Montant d'une période (en mois) pour une assurance ("" = toutes), d'après Paramètres.
  function montantAssurances(nom, mois) {
    var p = parametres(), coches = {}, total = 0, sansDuree = 0, pasteurs = 0;
    lignesListe(p.assurancesDroits).forEach(function (x) { String(x[1] || "").split("|").forEach(function (a) { a = a.trim().toLowerCase(); if (a) coches[a] = (coches[a] || 0) + 1; }); });
    lignesListe(p.assurancesListe).forEach(function (a) {
      if (nom && a[0].toLowerCase() !== nom.toLowerCase()) return;
      var m = Math.round(Number(a[1]) || 0), md = moisDuree(a[2]), n = coches[a[0].toLowerCase()] || 0; if (!m || !n) return;
      if (!md) { sansDuree++; return; }
      total += m * n * mois / md; pasteurs += n;
    });
    return { total: Math.round(total), pasteurs: pasteurs, sansDuree: sansDuree };
  }

  // Poches du compte à part (Paramètres, une par ligne) et leurs soldes.
  function pochesListe() {
    var vues = {};
    return String(parametres().compteAPartPoches || "").split(/\n/).map(function (x) { return x.trim().replace(/\s+/g, " "); }).filter(function (x) {
      if (!x || vues[x.toLowerCase()]) return false; vues[x.toLowerCase()] = true; return true;
    });
  }
  function soldesPoches() { return C.soldesPoches(S.etat.ecritures, S.etat.operations); }
  // Poches à proposer : celles de Paramètres, plus une poche retirée ou renommée qui a encore un solde.
  function pochesActives() {
    var noms = pochesListe(), sp = soldesPoches();
    if (!noms.length) return noms;
    Object.keys(sp).forEach(function (k) { if (k && sp[k] !== 0 && !noms.some(function (n) { return n.toLowerCase() === k.toLowerCase(); })) noms.push(k); });
    return noms;
  }
  function libPoche(p) { return p ? p : "Sans poche"; }
  // Tableau « Microfinance par poche » : chaque poche, « Sans poche » s'il reste quelque chose, et le total.
  function tableauPoches() {
    var ap = compteAPart(), noms = pochesListe(), sp = soldesPoches();
    Object.keys(sp).forEach(function (k) { if (k && noms.indexOf(k) < 0 && sp[k] !== 0) noms.push(k); });
    if (!ap.actif || !noms.length) return "";
    var total = 0;
    var lignes = noms.map(function (n) { total += sp[n] || 0; return "<tr><td>" + esc(n) + '</td><td class="n">' + fmt(sp[n] || 0) + "</td></tr>"; }).join("");
    if (sp[""]) { total += sp[""]; lignes += "<tr><td>Sans poche</td><td class=\"n\">" + fmt(sp[""]) + "</td></tr>"; }
    return '<h3>' + esc(ap.nom) + ' : solde par poche</h3><table class="poches">' + lignes + '<tr class="total"><td>Total « ' + esc(ap.nom) + ' »</td><td class="n">' + fmt(total) + "</td></tr></table>";
  }
  // Cases de montant, une par poche (mise de côté, retour, soldes de départ).
  function champsPoches(classe) {
    return '<div class="liste-poches">' + pochesActives().map(function (n, i) {
      return '<div class="ligne-poche"><label for="' + classe + i + '">' + esc(n) + '</label><input id="' + classe + i + '" class="' + classe + '" data-poche="' + esc(n) + '" inputmode="numeric" data-montant placeholder="0"></div>';
    }).join("") + "</div>";
  }
  function lirePoches(classe) {
    var r = [];
    Array.prototype.forEach.call(document.querySelectorAll("input." + classe), function (i) {
      var mt = Math.round(Number(String(i.value).replace(/[\s.]/g, "")) || 0);
      if (mt > 0) r.push({ poche: i.getAttribute("data-poche"), montant: mt });
    });
    return r;
  }
  function nommerPart(ecr) { var n = compteAPart().nom; ecr.forEach(function (e) { e.libelle = e.libelle.replace("du compte à part", "de « " + n + " »"); }); return ecr; }
  function optionsPayePar(avecBanqueDabord) {
    var o = avecBanqueDabord ? '<option value="banque">Banque</option><option value="caisse">Caisse</option>' : '<option value="caisse">Caisse</option><option value="banque">Banque</option>';
    var ap = compteAPart();
    return o + (ap.actif ? '<option value="apart">' + esc(ap.nom) + "</option>" : "");
  }

  function operations(type) { return S.etat.operations.filter(function (o) { return o.type === type; }); }
  function annulee(ref) { return C.operationAnnulee(S.etat.ecritures, ref); }

  function enregistrer(type, date, donnees, ecritures, idMessage, apres, suite) {
    var op = { id: donnees.id || C.nouvelId("O"), date: date, type: type, donnees: donnees };
    ecritures.forEach(function (e) { e.ref = op.id; });
    var soldesApres = C.soldes(S.etat.ecritures.concat(ecritures));
    var noms = { "571": "de caisse", "5211": "de banque", "521E": "d'épargne", "5381": "du compte « " + compteAPart().nom + " »" };
    for (var c in noms) {
      if ((soldesApres[c] || 0) < 0 && ecritures.some(function (e) { return e.credit === c; })) {
        message(idMessage, "Rien n'est enregistré : le solde " + noms[c] + " deviendrait négatif (" + fmt(soldesApres[c]) + "). Vérifiez le montant, ou saisissez d'abord les soldes de départ dans l'écran Ouverture.", "erreur");
        return Promise.resolve(false);
      }
    }
    return S.enregistrer(op, ecritures).then(function () {
      bandeau();
      if (apres) apres();
      message(idMessage, (S.etat.horsLigne && S.etat.enAttente ? "Enregistré sur cet appareil. Pas de connexion : l'envoi au classeur se fera au retour du réseau." : (S.etat.erreur ? S.etat.erreur : "Enregistré.")) + (suite ? " " + suite() : ""), S.etat.erreur || S.etat.horsLigne ? "info" : "ok");
    }).catch(function (err) { message(idMessage, err.message || String(err), "erreur"); });
  }

  // ---------- Bandeau et menu ----------
  var ECRANS = [
    ["accueil", "Accueil"], ["billetage", "Billetage"], ["controle", "Contrôle et PV"], ["depenses", "Dépenses"],
    ["banque", "Caisse et banque"], ["salaires", "Salaires"], ["dons", "Dons et legs"], ["journal", "Journal"], ["livres", "Grand livre et balance"],
    ["etats", "États annuels"], ["ouverture", "Ouverture"], ["parametres", "Paramètres"], ["reglages", "Accès"]
  ];

  function menu() {
    document.getElementById("menu").innerHTML = ECRANS.filter(function (e) { return !(sansSalaires() && e[0] === "salaires") && !(estAdjoint() && e[0] === "parametres"); }).map(function (e) {
      return '<button data-ecran="' + e[0] + '" class="' + (e[0] === ecranActuel ? "actif" : "") + '">' + e[1] + "</button>";
    }).join("");
    Array.prototype.forEach.call(document.querySelectorAll("#menu button"), function (b) {
      b.onclick = function () { aller(b.getAttribute("data-ecran")); };
    });
  }

  function bandeau() {
    var t = [];
    if (S.modeEssai()) t.push('<span class="alerte">Mode essai : données gardées seulement sur cet appareil</span>');
    else if (S.modeLocal()) { t.push("Sans Internet : la comptabilité est gardée seulement sur cet appareil"); var rs = rappelSauvegarde(); if (rs) t.push('<span class="alerte">' + esc(rs) + "</span>"); }
    else t.push(S.etat.role === "saisie" ? "Accès : saisie" : S.etat.role === "adjoint" ? "Accès : adjoint (sans les salaires)" : S.etat.role === "lecture" ? "Accès : lecture seule (sans les salaires)" : "Accès : aucune clé");
    if (S.etat.refuses) t.push('<span class="alerte">' + S.etat.refuses + " saisie(s) refusée(s) par cette clé, gardée(s) sur l'appareil : elles partiront avec la clé de saisie</span>");
    var coupe = !navigator.onLine || S.etat.horsLigne;
    if (avecClasseur() && (!S.etat.aJour || coupe)) t.push('<span class="alerte">' + (coupe ? "Hors connexion" : "Classeur pas relu") + " : chiffres " + (S.etat.derniereSynchro ? "du " + dateHeure(S.etat.derniereSynchro) : "jamais relus") + ", peut-être pas à jour</span>");
    if (S.etat.enAttente) t.push('<span class="alerte">' + S.etat.enAttente + " saisie(s) gardée(s) sur l'appareil, envoi " + (coupe ? "au retour du réseau" : "à refaire") + "</span>");
    if (S.etat.erreur) t.push('<span class="alerte">' + esc(S.etat.erreur) + "</span>");
    document.getElementById("bandeau").innerHTML = t.join(" ");
    var titre = window.CONFIG.nomAppli || "Comptabilité Église";
    document.getElementById("titre").textContent = titre; document.title = titre; afficherLogo();
    var pied = document.getElementById("pied"); if (pied) pied.textContent = "Version de l'appli : " + VERSION_APPLI;
  }

  function avecClasseur() { return !S.modeEssai() && !S.modeLocal(); }

  // ---------- Sauvegardes (surtout pour le mode sans Internet) ----------
  var JOURS_RAPPEL = 7;
  function joursDepuis(iso) { return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000); }
  // Texte du rappel, ou "" si la dernière sauvegarde est récente ou s'il n'y a rien à sauvegarder.
  function rappelSauvegarde() {
    var nb = S.etat.operations.length; if (!nb) return "";
    var d = S.derniereSauvegarde();
    if (!d) return "Aucune sauvegarde de cette comptabilité : faites-en une (écran Accès) et copiez-la sur un autre appareil.";
    var j = joursDepuis(d.le), nouv = nb - (d.operations || 0);
    if (j >= JOURS_RAPPEL && nouv > 0) return "Dernière sauvegarde il y a " + j + " jours, " + nouv + " opération(s) saisie(s) depuis : refaites une sauvegarde.";
    return "";
  }
  function fichierSauvegarde() { return "sauvegarde-comptabilite-" + aujourdhui() + ".json"; }
  var AVERT_SAUVEGARDE = "Ce fichier contient toute la comptabilité, y compris les noms des personnes payées et les montants des salaires et des soutiens. Gardez-le sur un appareil sûr et ne l'envoyez qu'à une personne de confiance.";
  function faireSauvegarde() {
    if (!window.confirm(AVERT_SAUVEGARDE + "\n\nTélécharger la sauvegarde ?")) return false;
    telecharger(fichierSauvegarde(), S.exporterSauvegarde(), "application/json");
    S.noterSauvegarde(); bandeau(); return true;
  }
  // Partage vers un autre appareil sans Internet (Bluetooth, Partage à proximité…) quand le téléphone le permet.
  function fichierPartageable() {
    try {
      var f = new File([S.exporterSauvegarde()], fichierSauvegarde(), { type: "application/json" });
      return navigator.canShare && navigator.share && navigator.canShare({ files: [f] }) ? f : null;
    } catch (e) { return null; }
  }
  function partagerSauvegarde(idMsg) {
    if (!window.confirm(AVERT_SAUVEGARDE + "\n\nEnvoyer la sauvegarde ?")) return;
    var f = fichierPartageable(); if (!f) { message(idMsg, "Ce téléphone ne permet pas l'envoi direct : téléchargez la sauvegarde, puis envoyez le fichier depuis le dossier Téléchargements.", "erreur"); return; }
    navigator.share({ files: [f], title: "Sauvegarde de la comptabilité" }).then(function () { S.noterSauvegarde(); bandeau(); message(idMsg, "Sauvegarde envoyée. Vérifiez qu'elle est bien arrivée sur l'autre appareil.", "ok"); })
      .catch(function (e) { if (e && e.name === "AbortError") return; message(idMsg, "Envoi impossible : " + (e && e.message || e), "erreur"); });
  }
  function carteSauvegarde(idPre) {
    var d = S.derniereSauvegarde(), rs = rappelSauvegarde();
    return '<section class="carte"><h2>Sauvegarde</h2>' +
      '<p class="petit">' + (d ? "Dernière sauvegarde : " + dateHeure(d.le) + " (" + (d.operations || 0) + " opération(s))." : "Aucune sauvegarde faite depuis cet appareil.") + "</p>" +
      (rs ? '<div class="message erreur">' + esc(rs) + "</div>" : "") +
      '<p class="petit">Sans Internet, tout est sur cet appareil : s\'il est perdu, volé ou en panne, tout est perdu. Faites une sauvegarde au moins chaque semaine et copiez-la sur un autre appareil (téléphone d\'un membre de l\'équipe, ordinateur, clé USB). ' + esc(AVERT_SAUVEGARDE) + "</p>" +
      '<button class="principal" id="' + idPre + '_sauv">Télécharger une sauvegarde</button>' +
      (fichierPartageable() ? '<button class="secondaire" id="' + idPre + '_part">Envoyer la sauvegarde vers un autre appareil</button>' : "") +
      '<div id="' + idPre + '_msg"></div></section>';
  }
  function brancherCarteSauvegarde(idPre, apres) {
    var b = document.getElementById(idPre + "_sauv");
    if (b) b.onclick = function () { if (faireSauvegarde()) { if (apres) apres(); message(idPre + "_msg", "Sauvegarde téléchargée. Copiez maintenant le fichier sur un autre appareil.", "ok"); } };
    var p = document.getElementById(idPre + "_part");
    if (p) p.onclick = function () { partagerSauvegarde(idPre + "_msg"); };
  }

  function aller(ecran) {
    if (!VUES[ecran] || (ecran === "salaires" && sansSalaires()) || (ecran === "parametres" && estAdjoint())) ecran = "accueil";
    ecranActuel = ecran; menu(); VUES[ecran]();
    if (location.hash !== "#" + ecran) { try { history.replaceState(null, "", "#" + ecran); } catch (e) {} }
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  function dateHeure(iso) { var d = new Date(iso); return dateFr(iso.slice(0, 10)) + " à " + (d.getHours() < 10 ? "0" : "") + d.getHours() + " h " + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(); }

  // ---------- Accueil ----------
  function vueAccueil() {
    var s = C.soldes(S.etat.ecritures);
    var mois = aujourdhui().slice(0, 7);
    var r = C.recapMensuel(S.etat.ecritures, mois);
    var titreSoldes = S.modeEssai() ? "Soldes (mode essai, cet appareil)" : S.modeLocal() ? "Soldes (sans Internet, cet appareil)" : (S.etat.aJour && navigator.onLine ? "Soldes à jour" : "Soldes au dernier relevé" + (S.etat.derniereSynchro ? " du " + dateHeure(S.etat.derniereSynchro) : "") + " : pas à jour");
    var h = '<section class="carte"><h2>' + titreSoldes + '</h2><div class="chiffres">' +
      chiffre("Caisse", s["571"]) + chiffre("Banque", s["5211"]) + chiffre("Épargne", s["521E"]) + (compteAPart().actif ? chiffre(compteAPart().nom, s["5381"]) : "") +
      chiffre("Dû à la CNPS", -(s["431"] || 0)) + chiffre("ITS dû aux impôts", -(s["447"] || 0)) + "</div>" + tableauPoches() + "</section>";
    var an = mois.slice(0, 4), cumul = cumulAnnee(S.etat.ecritures, an), p0 = parametres();
    h += '<section class="carte"><h2>Mois en cours (' + mois + ") et cumul de l'année " + an + "</h2>" +
      tableRecap([[mois, r], ["Cumul de l'année " + an, cumul]], { sansTotal: true, cumul: true }) +
      '<p class="petit">Le cumul additionne les douze mois de ' + an + " : c'est la ligne Total de l'écran « États annuels » pour " + an + "." +
      (Number(an) < Number(p0.annee) ? " L'exercice " + esc(p0.annee) + " n'a pas encore commencé : ce cumul porte sur " + an + "." : "") + "</p></section>";
    if (!operations("ouverture").length) h += '<section class="carte"><div class="message info">Pour commencer : écran « Paramètres » (taux de la quote-part, soutiens, salariés), puis écran « Ouverture » (soldes de caisse, de banque et d\'épargne au 31 décembre).</div></section>';
    if (S.modeEssai()) h += '<section class="carte"><div class="message info">Mode essai. Pour brancher le classeur Google de votre église, ouvrez l\'écran « Accès ».</div></section>';
    if (S.modeLocal() && rappelSauvegarde()) h += carteSauvegarde("a");
    if (avecClasseur()) h += '<section class="carte"><button class="secondaire" id="synchro">Envoyer les saisies en attente et relire le classeur</button><div id="msgSynchro"></div></section>';
    contenu.innerHTML = h;
    brancherCarteSauvegarde("a", vueAccueil);
    var b = document.getElementById("synchro");
    if (b) b.onclick = function () { S.charger().then(function () { bandeau(); vueAccueil(); message("msgSynchro", S.etat.horsLigne ? "Pas de connexion : rien n'a été relu ni envoyé." : (S.etat.erreur || "Classeur relu."), S.etat.erreur || S.etat.horsLigne ? "erreur" : "ok"); }); };
  }
  function chiffre(lib, v) { return '<div class="chiffre"><div class="lib">' + esc(lib) + '</div><div class="val">' + fmt(v || 0) + "</div></div>"; }

  var CLES_RECAP = ["dimes", "offrandesDimanche", "offrandesSemaine", "dons", "quotePart", "depensesDimanche", "depensesAutres", "salaires", "net"];
  // Les douze mois d'une année, comme l'écran « États annuels ».
  function moisDeLAnnee(E, an) {
    var l = [];
    for (var m = 1; m <= 12; m++) { var k = an + "-" + (m < 10 ? "0" : "") + m; l.push([k, C.recapMensuel(E, k)]); }
    return l;
  }
  // Même somme que la ligne Total de « États annuels ».
  function cumulAnnee(E, an) {
    var t = {};
    CLES_RECAP.forEach(function (k) { t[k] = 0; });
    moisDeLAnnee(E, an).forEach(function (l) { CLES_RECAP.forEach(function (k) { t[k] += l[1][k]; }); });
    return t;
  }
  function tableRecap(lignes, options) {
    options = options || {};
    var h = '<table><tr><th>Mois</th><th class="n">Dîmes</th><th class="n">Offrandes dim.</th><th class="n">Offrandes semaine</th><th class="n">Dons</th><th class="n">Quote-part</th><th class="n">Dépenses dim.</th><th class="n">Autres dépenses</th><th class="n">Salaires</th><th class="n">Net</th></tr>';
    var t = { dimes: 0, offrandesDimanche: 0, offrandesSemaine: 0, dons: 0, quotePart: 0, depensesDimanche: 0, depensesAutres: 0, salaires: 0, net: 0 };
    lignes.forEach(function (l, i) {
      var r = l[1];
      Object.keys(t).forEach(function (k) { t[k] += r[k]; });
      h += "<tr" + (options.cumul && i === lignes.length - 1 ? ' class="total cumul"' : "") + "><td>" + esc(l[0]) + "</td>" + ["dimes", "offrandesDimanche", "offrandesSemaine", "dons", "quotePart", "depensesDimanche", "depensesAutres", "salaires", "net"].map(function (k) { return '<td class="n">' + fmt(r[k]) + "</td>"; }).join("") + "</tr>";
    });
    if (lignes.length > 1 && !options.sansTotal) h += '<tr class="total"><td>Total</td>' + ["dimes", "offrandesDimanche", "offrandesSemaine", "dons", "quotePart", "depensesDimanche", "depensesAutres", "salaires", "net"].map(function (k) { return '<td class="n">' + fmt(t[k]) + "</td>"; }).join("") + "</tr>";
    return h + "</table>";
  }

  // ---------- Paramètres (nom, exercice, quote-part, soutiens, pasteurs, CNPS) ----------
  function afficherLogo() {
    var im = document.getElementById("logo_entete"), l = S.logo();
    if (!im) return;
    if (l) { im.src = l; im.hidden = false; im.alt = "Logo de l'église"; } else { im.removeAttribute("src"); im.hidden = true; }
  }
  // Réduit l'image choisie (côté le plus long : 256 px) avant de la garder sur l'appareil.
  function reduireImage(fichier, fini) {
    if (!fichier || !/^image\//.test(fichier.type)) return fini("Choisissez une image (photo, PNG ou JPEG).");
    var lecteur = new FileReader();
    lecteur.onerror = function () { fini("Impossible de lire cette image."); };
    lecteur.onload = function () {
      var img = new Image();
      img.onerror = function () { fini("Impossible d'ouvrir cette image."); };
      img.onload = function () {
        var max = 256, r = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * r)); c.height = Math.max(1, Math.round(img.height * r));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        var u = c.toDataURL("image/png");
        if (u.length > 300000) u = c.toDataURL("image/jpeg", 0.85);
        fini("", u);
      };
      img.src = lecteur.result;
    };
    lecteur.readAsDataURL(fichier);
  }
  function blocLogo() {
    var l = S.logo();
    return '<h3>Logo de l\'église</h3><p class="petit">Affiché en haut de l\'appli et sur le procès-verbal. Il reste sur cet appareil : il n\'est envoyé ni au classeur ni ailleurs. À choisir une fois sur chaque téléphone ou ordinateur.</p>' +
      '<div class="logo-choix">' + (l ? '<img id="o_logo_apercu" class="logo-apercu" alt="Logo de l\'église" src="' + l + '">' : '<span class="petit" id="o_logo_apercu">Aucun logo choisi.</span>') +
      '<label class="bouton-fichier secondaire">Choisir une image<input id="o_logo" type="file" accept="image/*"></label>' +
      (l ? '<button class="secondaire" id="o_logo_retirer">Retirer le logo</button>' : "") + '</div><div id="msgLogo"></div>';
  }
  function brancherLogo() {
    var f = document.getElementById("o_logo"), r = document.getElementById("o_logo_retirer");
    if (f) f.onchange = function () {
      reduireImage(f.files && f.files[0], function (err, u) {
        if (!err) err = S.enregistrerLogo(u);
        if (err) return message("msgLogo", err, "erreur");
        vueParametres(); afficherLogo(); message("msgLogo", "Logo enregistré sur cet appareil.", "ok");
      });
    };
    if (r) r.onclick = function () { S.enregistrerLogo(""); vueParametres(); afficherLogo(); message("msgLogo", "Logo retiré de cet appareil.", "ok"); };
  }
  function blocApparence() {
    var A = window.APPARENCE;
    if (!A) return "";
    var a = A.lire();
    return '<h3>Apparence</h3><p class="petit">Thème et couleur de l\'appli sur cet appareil. Les documents imprimés restent en noir sur blanc.</p>' +
      '<div class="ligne"><div><label>Thème</label><select id="o_theme">' + A.THEMES.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === a.theme ? " selected" : "") + ">" + esc(t[1]) + "</option>"; }).join("") + "</select></div></div>" +
      '<label>Couleur principale</label><div class="couleurs" role="radiogroup" aria-label="Couleur principale">' +
      A.COULEURS.map(function (c) {
        return '<button type="button" class="pastille' + (c.code === a.couleur ? " choisie" : "") + '" role="radio" aria-checked="' + (c.code === a.couleur) + '" data-couleur="' + c.code + '"><span class="rond" style="background:' + c.primaire + '"></span>' + esc(c.nom) + "</button>";
      }).join("") + "</div>";
  }
  function brancherApparence() {
    var A = window.APPARENCE, t = document.getElementById("o_theme");
    if (!A || !t) return;
    t.onchange = function () { var a = A.lire(); a.theme = t.value; A.enregistrer(a); };
    Array.prototype.forEach.call(document.querySelectorAll(".pastille"), function (b) {
      b.onclick = function () {
        var a = A.lire(); a.couleur = b.getAttribute("data-couleur"); A.enregistrer(a);
        Array.prototype.forEach.call(document.querySelectorAll(".pastille"), function (x) { var ok = x === b; x.classList.toggle("choisie", ok); x.setAttribute("aria-checked", ok); });
      };
    });
  }
  function vueParametres() {
    var p = parametres();
    var h = '<section class="carte"><h2>Paramètres</h2>';
    h += '<div class="ligne"><div><label>Nom de l\'église</label><input id="o_nom" value="' + esc(p.nomEglise) + '"></div>' +
      '<div><label>Exercice</label><input id="o_annee" type="number" value="' + esc(p.annee) + '"></div></div>';
    h += '<h3>Quote-part</h3><div class="ligne"><div><label>Taux (%)</label><input id="o_taux" type="number" step="0.01" value="' + (p.quotePartTaux * 100) + '"></div>' +
      '<div><label>Arrondi au multiple supérieur de (F)</label><input id="o_arr" type="number" value="' + esc(p.quotePartArrondi) + '"></div></div>';
    h += '<h3>Compte à part</h3><p class="petit">Pour l\'argent de l\'église mis de côté ailleurs qu\'en caisse ou en banque, par exemple dans une microfinance pour payer des assurances à l\'échéance. Il ne contient que l\'argent de l\'église : un salaire ou un soutien déposé sur le compte d\'une personne reste une dépense payée par la caisse. Laissez vide si l\'église n\'en a pas.</p>' +
      '<div class="ligne"><div><label>Nom du compte à part</label><input id="o_apart" autocomplete="off" placeholder="Ex. : Microfinance" value="' + esc(p.compteAPartNom) + '"></div></div>' +
      '<h4>Poches de ce compte (facultatif)</h4><div class="liste-poches-param" id="o_poches"></div><button class="secondaire" id="o_poches_plus" type="button">+ Ajouter une ligne</button>' +
      '<p class="petit">Chaque poche a son solde : ce qui est mis de côté pour elle, moins ce qui a été payé avec. Une poche retirée ou renommée qui contient encore de l\'argent reste affichée sous son ancien nom, avec son solde, jusqu\'à ce qu\'il soit vidé.</p>';
    h += '<h3>Soutiens de fin de mois</h3><p class="petit">Une ligne par personne : nom, fonction et montant habituel. Retirer une personne ne change rien aux soutiens déjà enregistrés.</p>' +
      '<div class="liste-lignes"><div class="entetes-liste"><span>Nom</span><span>Fonction</span><span>Montant (F)</span><span></span></div><div id="o_soutiens"></div></div><button class="secondaire" id="o_sout_plus" type="button">+ Ajouter une ligne</button>';
    h += '<h3>Assurances des pasteurs et salariés</h3><p class="petit">Écrivez chaque assurance une seule fois : son nom, le montant par personne et la durée que ce montant couvre. Sans durée, l\'appli ne calcule rien au paiement.</p>' +
      '<div class="liste-assur" id="o_assur"></div><button class="secondaire" id="o_assur_plus" type="button">+ Ajouter une assurance</button>' +
      '<p class="petit">Puis, dans « Salariés de l\'église » ci-dessous, cochez sur la ligne de chaque personne les assurances auxquelles elle a droit.</p><div id="o_assur_tot"></div>';
    h += '<h3>Salariés de l\'église</h3><p class="petit">Une ligne par salarié, pasteur ou autre : nom, fonction (par exemple pasteur principal, gardien, secrétaire) et salaire brut mensuel.</p>' +
      '<div class="liste-lignes"><div class="entetes-liste"><span>Nom</span><span>Fonction</span><span>Salaire brut (F)</span><span></span></div><div id="o_pasteurs"></div></div><button class="secondaire" id="o_past_plus" type="button">+ Ajouter une ligne</button>';
    h += '<h3>Taux CNPS (à confirmer auprès de la CNPS)</h3><div class="ligne">' +
      champTaux("o_rs", "Retraite, part du salarié (%)", p.cnpsRetraiteSalarie) + champTaux("o_re", "Retraite, part de l'église (%)", p.cnpsRetraiteEmployeur) +
      champTaux("o_pf", "Prestations familiales (%)", p.cnpsPrestationsFamiliales) + champTaux("o_mat", "Maternité (%)", p.cnpsMaternite) +
      champTaux("o_at", "Accidents du travail (%)", p.cnpsAccidentTravail) + "</div>";
    if (peutTout()) h += '<button class="principal" id="o_param">Enregistrer les paramètres</button>';
    else if (sansSalaires()) h += '<div class="message info">Avec cette clé, les paramètres ne se modifient pas, et les listes de personnes (salariés, soutiens, assurances par personne) ne sont pas envoyées à cet appareil.</div>';
    h += '<div id="msgParam"></div></section>';
    h += '<section class="carte">' + blocLogo() + "</section>";
    if (window.APPARENCE) h += '<section class="carte">' + blocApparence() + "</section>";
    contenu.innerHTML = h;
    brancherLogo();
    brancherApparence();
    var typesSoutien = [["EPOUSES", "Épouse de pasteur"], ["ETUD", "Étudiant pasteur"]];
    function ligneSoutien(x) {
      var t = (x[1] || "EPOUSES").toUpperCase(), types = typesSoutien.slice();
      if (!types.some(function (y) { return y[0] === t; })) types.push([t, (C.categorie(t) || {}).libelle || t]);
      return '<div class="ligne-personne"><input class="ls_nom" aria-label="Nom" placeholder="Nom" value="' + esc(x[0] || "") + '">' +
        '<select class="ls_type" aria-label="Fonction">' + types.map(function (y) { return '<option value="' + esc(y[0]) + '"' + (y[0] === t ? " selected" : "") + ">" + esc(y[1]) + "</option>"; }).join("") + "</select>" +
        '<input class="ls_mt" aria-label="Montant" placeholder="Montant (F)" inputmode="numeric" data-montant value="' + esc(x[2] || "") + '">' +
        '<button class="retirer" type="button" title="Retirer cette ligne" aria-label="Retirer cette ligne">✕</button></div>';
    }
    // Salariés non soumis aux retenues : liste à part (un nom par ligne), décochée ici ; cochée par défaut.
    var sansRet = {}; lignesListe(p.sansRetenues).forEach(function (x) { sansRet[x[0].toLowerCase()] = true; });
    function lignePasteur(x) {
      return '<div class="ligne-personne"><input class="lp_nom" aria-label="Nom" placeholder="Nom" value="' + esc(x[0] || "") + '">' +
        '<input class="lp_fct" aria-label="Fonction" placeholder="Fonction (facultatif)" value="' + esc(x[2] || "") + '">' +
        '<input class="lp_mt" aria-label="Salaire brut" placeholder="Salaire brut (F)" inputmode="numeric" data-montant value="' + esc(x[1] && x[1] !== "0" ? x[1] : "") + '">' +
        '<button class="retirer" type="button" title="Retirer cette ligne" aria-label="Retirer cette ligne">✕</button>' +
        '<label class="lp_ret_l"><input type="checkbox" class="lp_ret"' + (sansRet[String(x[0] || "").toLowerCase()] ? "" : " checked") + '> Soumis aux retenues (ITS, CNPS)</label>' +
        '<div class="lp_assur" data-nom-initial="' + esc(x[0] || "") + '"></div></div>';
    }
    function remplir(id, lignes, fabrique, vide) {
      var z = document.getElementById(id);
      z.innerHTML = (lignes.length ? lignes : [vide]).map(fabrique).join("");
    }
    remplir("o_soutiens", lignesListe(p.soutiens), ligneSoutien, ["", "EPOUSES", ""]);
    remplir("o_pasteurs", lignesListe(p.pasteurs), lignePasteur, ["", "", ""]);
    function lignePoche(x) {
      return '<div class="ligne-poche-param"><input class="lpo_nom" aria-label="Nom de la poche" placeholder="Nom de la poche (ex. : Entretien)" autocomplete="off" value="' + esc(x[0] || "") + '">' +
        '<button class="retirer" type="button" title="Retirer cette poche" aria-label="Retirer cette poche">✕</button></div>';
    }
    remplir("o_poches", String(p.compteAPartPoches || "").split(/\n/).map(function (x) { return [x.trim()]; }).filter(function (x) { return x[0]; }), lignePoche, [""]);
    document.getElementById("o_poches_plus").onclick = function () { document.getElementById("o_poches").insertAdjacentHTML("beforeend", lignePoche([""])); var i = document.querySelectorAll("#o_poches .lpo_nom"); i[i.length - 1].focus(); };
    function ligneAssur(x) {
      return '<div class="ligne-assur"><input class="la_nom" aria-label="Nom de l\'assurance" placeholder="Nom de l\'assurance" autocomplete="off" value="' + esc(x[0] || "") + '">' +
        '<input class="la_mt" aria-label="Montant par personne" placeholder="Montant par personne (F)" inputmode="numeric" data-montant value="' + esc(x[1] || "") + '">' +
        '<select class="la_dur" aria-label="Durée couverte par ce montant"><option value="">Durée ?</option>' + DUREES.map(function (d) { return '<option value="' + d[0] + '"' + (x[2] === d[0] ? " selected" : "") + ">par " + d[1] + "</option>"; }).join("") + "</select>" +
        '<button class="retirer" type="button" title="Retirer cette assurance" aria-label="Retirer cette assurance">✕</button></div>';
    }
    remplir("o_assur", lignesListe(p.assurancesListe), ligneAssur, ["", "", ""]);
    var droits = {}; // personne (nom enregistré) -> { assurance: true }
    lignesListe(p.assurancesDroits).forEach(function (x) { droits[x[0]] = {}; String(x[1] || "").split("|").forEach(function (a) { a = a.trim(); if (a) droits[x[0]][a] = true; }); });
    function assurancesEcrites() {
      var r = [];
      document.querySelectorAll("#o_assur .ligne-assur").forEach(function (l) {
        var n = nettoyer(l.querySelector(".la_nom").value); if (!n || r.some(function (y) { return y[0].toLowerCase() === n.toLowerCase(); })) return;
        r.push([n, montantDe(l.querySelector(".la_mt").value), l.querySelector(".la_dur").value]);
      });
      return r;
    }
    // Cases « assurances » sur chaque ligne de salarié ; l'état coché suit la ligne, même si le nom change.
    function majAssur() {
      var as = assurancesEcrites(), compte = {};
      document.querySelectorAll("#o_pasteurs .ligne-personne").forEach(function (l) {
        var z = l.querySelector(".lp_assur"), etat = {};
        if (!z) return;
        if (z.hasAttribute("data-pret")) z.querySelectorAll("input.ld").forEach(function (c) { etat[c.getAttribute("data-a")] = c.checked; });
        else { etat = droits[z.getAttribute("data-nom-initial")] || {}; z.setAttribute("data-pret", "1"); }
        var nom = nettoyer(l.querySelector(".lp_nom").value);
        z.innerHTML = as.length ? '<span class="petit">Assurances :</span> ' + as.map(function (a) {
          var ok = !!etat[a[0]]; if (ok && nom) compte[a[0]] = (compte[a[0]] || 0) + 1;
          return '<label class="case-assur"><input type="checkbox" class="ld" data-a="' + esc(a[0]) + '"' + (ok ? " checked" : "") + "> " + esc(a[0]) + "</label>";
        }).join("") : "";
      });
      document.getElementById("o_assur_tot").innerHTML = totauxAssurances(as, function (a) { return compte[a] || 0; });
    }
    document.getElementById("o_assur").addEventListener("input", majAssur);
    document.getElementById("o_assur").addEventListener("change", majAssur);
    document.getElementById("o_pasteurs").addEventListener("change", majAssur);
    majAssur();
    document.getElementById("o_assur_plus").onclick = function () { document.getElementById("o_assur").insertAdjacentHTML("beforeend", ligneAssur(["", "", ""])); var i = document.querySelectorAll("#o_assur .la_nom"); i[i.length - 1].focus(); majAssur(); };
    if (contenu._retirerLignes) contenu.removeEventListener("click", contenu._retirerLignes);
    contenu._retirerLignes = function (ev) {
      var b = ev.target;
      if (!b.classList || !b.classList.contains("retirer")) return;
      var l = b.closest(".ligne-personne, .ligne-assur, .ligne-poche-param"), z = l && l.parentNode;
      if (!z) return;
      z.removeChild(l);
      if (z.id === "o_poches") { if (!z.querySelector(".ligne-poche-param")) z.insertAdjacentHTML("beforeend", lignePoche([""])); return; }
      if (z.id === "o_assur") { if (!z.querySelector(".ligne-assur")) z.insertAdjacentHTML("beforeend", ligneAssur(["", "", ""])); majAssur(); return; }
      if (!z.querySelector(".ligne-personne")) z.insertAdjacentHTML("beforeend", z.id === "o_soutiens" ? ligneSoutien(["", "EPOUSES", ""]) : lignePasteur(["", "", ""]));
      if (z.id === "o_pasteurs") majAssur();
    };
    contenu.addEventListener("click", contenu._retirerLignes);
    document.getElementById("o_sout_plus").onclick = function () { document.getElementById("o_soutiens").insertAdjacentHTML("beforeend", ligneSoutien(["", "EPOUSES", ""])); var i = document.querySelectorAll("#o_soutiens .ls_nom"); i[i.length - 1].focus(); };
    document.getElementById("o_past_plus").onclick = function () { document.getElementById("o_pasteurs").insertAdjacentHTML("beforeend", lignePasteur(["", "", ""])); majAssur(); var i = document.querySelectorAll("#o_pasteurs .lp_nom"); i[i.length - 1].focus(); };
    function nettoyer(t) { return String(t || "").replace(/[;\n\r]/g, " ").replace(/\s+/g, " ").trim(); }
    function montantDe(t) { return String(t || "").replace(/[\s\u00a0\u202f.]/g, ""); }
    function lireListes() {
      var err = "", sout = [], past = [], sansR = [];
      document.querySelectorAll("#o_soutiens .ligne-personne").forEach(function (l) {
        var n = nettoyer(l.querySelector(".ls_nom").value), m = montantDe(l.querySelector(".ls_mt").value);
        if (!n && !m) return;
        if (!n) { err = err || "Soutiens : une ligne a un montant mais pas de nom."; return; }
        if (m && !/^\d+$/.test(m)) { err = err || "Soutiens : le montant de " + n + " doit être un nombre."; return; }
        sout.push(n + " ; " + l.querySelector(".ls_type").value + " ; " + (m || "0"));
      });
      document.querySelectorAll("#o_pasteurs .ligne-personne").forEach(function (l) {
        var n = nettoyer(l.querySelector(".lp_nom").value), m = montantDe(l.querySelector(".lp_mt").value), f = nettoyer(l.querySelector(".lp_fct").value);
        if (!n && !m && !f) return;
        if (!n) { err = err || "Salariés : une ligne n'a pas de nom."; return; }
        if (m && !/^\d+$/.test(m)) { err = err || "Salariés : le salaire de " + n + " doit être un nombre."; return; }
        past.push(n + " ; " + (m || "0") + (f ? " ; " + f : ""));
        var rc = l.querySelector(".lp_ret"); if (rc && !rc.checked) sansR.push(n);
      });
      var assur = [], vus = {};
      document.querySelectorAll("#o_assur .ligne-assur").forEach(function (l) {
        var n = nettoyer(l.querySelector(".la_nom").value), m = montantDe(l.querySelector(".la_mt").value), du = l.querySelector(".la_dur").value;
        if (!n && !m) return;
        if (!n) { err = err || "Assurances : une ligne a un montant mais pas de nom."; return; }
        if (vus[n.toLowerCase()]) { err = err || "Assurances : « " + n + " » est écrite deux fois."; return; }
        if (m && !/^\d+$/.test(m)) { err = err || "Assurances : le montant de « " + n + " » doit être un nombre."; return; }
        vus[n.toLowerCase()] = true; assur.push(n + " ; " + (m || "0") + (du ? " ; " + du : ""));
      });
      var noms = assur.map(function (x) { return x.split(" ; ")[0]; }), dr = [];
      document.querySelectorAll("#o_pasteurs .ligne-personne").forEach(function (l) {
        var n = nettoyer(l.querySelector(".lp_nom").value); if (!n) return;
        var a = []; l.querySelectorAll(".lp_assur input.ld").forEach(function (c) { if (c.checked && noms.indexOf(c.getAttribute("data-a")) >= 0) a.push(c.getAttribute("data-a")); });
        if (a.length) dr.push(n + " ; " + a.join(" | "));
      });
      return { err: err, soutiens: sout.join("\n"), pasteurs: past.join("\n"), assurancesListe: assur.join("\n"), assurancesDroits: dr.join("\n"), sansRetenues: sansR.join("\n") };
    }
    var bp = document.getElementById("o_param");
    if (bp) bp.onclick = function () {
      var listes = lireListes();
      if (listes.err) { message("msgParam", listes.err, "erreur"); return; }
      var d = {
        nomEglise: val("o_nom"), annee: num("o_annee"), quotePartTaux: Number(val("o_taux")) / 100, quotePartArrondi: num("o_arr"), compteAPartNom: val("o_apart").trim(), compteAPartPoches: (function () { var vus = {}; return [].map.call(document.querySelectorAll("#o_poches .lpo_nom"), function (i) { return nettoyer(i.value); }).filter(function (x) { if (!x || vus[x.toLowerCase()]) return false; vus[x.toLowerCase()] = true; return true; }).join("\n"); })(),
        soutiens: listes.soutiens, pasteurs: listes.pasteurs, assurancesListe: listes.assurancesListe, assurancesDroits: listes.assurancesDroits, sansRetenues: listes.sansRetenues,
        cnpsRetraiteSalarie: Number(val("o_rs")) / 100, cnpsRetraiteEmployeur: Number(val("o_re")) / 100,
        cnpsPrestationsFamiliales: Number(val("o_pf")) / 100, cnpsMaternite: Number(val("o_mat")) / 100, cnpsAccidentTravail: Number(val("o_at")) / 100
      };
      enregistrer("parametres", aujourdhui(), d, [], "msgParam", bandeau);
    };
  }

  // ---------- Ouverture (soldes de départ) ----------
  function vueOuverture() {
    var p = parametres();
    var ouv = operations("ouverture"), ap = compteAPart();
    var h = '<section class="carte"><h2>Ouverture de l\'exercice ' + esc(p.annee) + ' : soldes de départ</h2>';
    h += '<p class="petit">Le taux de la quote-part, les soutiens, les salariés et le nom de l\'église se règlent dans l\'écran « Paramètres ».</p>';
    if (ouv.length && !ouv.every(function (o) { return annulee(o.id); })) {
      var d = ouv[ouv.length - 1].donnees;
      h += '<p>Ouverture enregistrée le ' + dateFr(ouv[ouv.length - 1].date) + " : caisse " + fmt(d.caisse) + ", banque " + fmt(d.banque) + ", épargne " + fmt(d.epargne) + (d.apart ? ", " + esc(ap.nom) + " " + fmt(d.apart) : "") + ". Pour la corriger, annulez-la dans le Journal puis saisissez-la de nouveau.</p>";
      // Compte à part créé après l'ouverture : son solde de départ se saisit à part.
      var dejaPart = S.etat.ecritures.some(function (e) { return e.type === "ouverture" && e.debit === "5381" && !annulee(e.ref); });
      if (ap.actif && !dejaPart && peutTout()) h += '<h3>Solde de départ « ' + esc(ap.nom) + ' »</h3><div class="ligne"><div><label>Date</label><input id="o_date_part" type="date" value="' + esc(ouv[ouv.length - 1].date) + '"></div>' + (pochesListe().length ? "</div>" + blocPochesOuverture() : '<div><label>' + esc(ap.nom) + ' au 31 décembre (F)</label><input id="o_part" inputmode="numeric" data-montant></div></div>') + '<button class="principal" id="o_part_ok">Enregistrer ce solde de départ</button>';
    } else {
      h += '<div class="ligne"><div><label>Date d\'ouverture</label><input id="o_date" type="date" value="' + p.annee + '-01-01"></div>' +
        '<div><label>Caisse au 31 décembre (F)</label><input id="o_caisse" inputmode="numeric" data-montant></div>' +
        '<div><label>Banque au 31 décembre (F)</label><input id="o_banque" inputmode="numeric" data-montant></div>' +
        '<div><label>Épargne au 31 décembre (F)</label><input id="o_epargne" inputmode="numeric" data-montant></div>' +
        (ap.actif && !pochesListe().length ? '<div><label>' + esc(ap.nom) + ' au 31 décembre (F)</label><input id="o_part" inputmode="numeric" data-montant></div>' : "") + '</div>' +
        (ap.actif && pochesListe().length ? blocPochesOuverture() : "");
      if (peutTout()) h += '<button class="principal" id="o_ouvrir">Enregistrer les soldes de départ</button>';
      else if (estAdjoint()) h += '<div class="message info">Les soldes de départ se saisissent avec la clé de saisie.</div>';
    }
    h += '<div id="msgOuv"></div></section>';
    contenu.innerHTML = h;
    function blocPochesOuverture() { return '<h3>' + esc(ap.nom) + ' au 31 décembre, par poche (F)</h3>' + champsPoches("o_pp"); }
    // Lignes de solde de départ du compte à part : une par poche, ou une seule sans poches.
    function departPart(date, d) {
      if (!pochesListe().length) { d.apart = num("o_part"); return nommerPart(C.ecrituresOuverture(date, 0, 0, 0, d.apart)); }
      var lp = lirePoches("o_pp"), ecr = [];
      d.poches = {}; d.apartPoches = {}; d.apart = 0;
      lp.forEach(function (x) {
        var e = nommerPart(C.ecrituresOuverture(date, 0, 0, 0, x.montant))[0];
        e.libelle += " – " + x.poche; d.poches[e.id] = x.poche; d.apartPoches[x.poche] = x.montant; d.apart += x.montant; ecr.push(e);
      });
      return ecr;
    }
    var bpart = document.getElementById("o_part_ok");
    if (bpart) bpart.onclick = function () {
      var date = val("o_date_part"), d = {}, ecr = departPart(date, d);
      if (!d.apart) { message("msgOuv", "Indiquez le solde de départ.", "erreur"); return; }
      enregistrer("ouverture_part", date, d, ecr, "msgOuv", vueOuverture);
    };
    var bo = document.getElementById("o_ouvrir");
    if (bo) bo.onclick = function () {
      var date = val("o_date");
      var d = { caisse: num("o_caisse"), banque: num("o_banque"), epargne: num("o_epargne") };
      var ecr = nommerPart(C.ecrituresOuverture(date, d.caisse, d.banque, d.epargne, 0));
      if (ap.actif) ecr = ecr.concat(departPart(date, d));
      enregistrer("ouverture", date, d, ecr, "msgOuv", vueOuverture);
    };
  }
  function champTaux(id, lib, v) { return '<div><label>' + esc(lib) + '</label><input id="' + id + '" type="number" step="0.01" value="' + Math.round(v * 10000) / 100 + '"></div>'; }

  // ---------- Billetage ----------
  // Grille de billetage. Les cases sont écrites colonne par colonne (toutes les offrandes, puis toutes les dîmes)
  // et placées en lignes par la grille CSS : Tab, la touche « Suivant » d'Android et les flèches de l'iPhone
  // descendent donc dans la colonne, comme Entrée (voir brancherGrille).
  function grilleBilletage(prefixe, detail, lectureSeule) {
    var lignes = [{ entete: "Coupure" }, { section: "Billets" }];
    P.coupures.billets.forEach(function (v) { lignes.push({ cle: "b" + v, lib: v.toLocaleString("fr-FR") + " F" }); });
    lignes.push({ section: "Pièces" });
    P.coupures.pieces.forEach(function (v) { lignes.push({ cle: "p" + v, lib: v + " F" }); });
    lignes.push({ total: true });
    var nbCases = (P.coupures.billets.length + P.coupures.pieces.length) * 2, rang = 0;
    // Cellules d'en-tête : classe « tete » (et non « entete », déjà prise par la barre du haut de l'appli :
    // la grille en recevait les marges, la position collante et la disparition à l'impression).
    var h = '<div class="grille-defile"><div class="billetage-grille" style="grid-template-rows:repeat(' + lignes.length + ',auto)">';
    h += lignes.map(function (l) {
      if (l.entete) return '<div class="cel c1 tete">Coupure</div>';
      if (l.section) return '<div class="cel c1 section">' + l.section + "</div>";
      if (l.total) return '<div class="cel c1 total">Total</div>';
      return '<div class="cel c1">' + l.lib + "</div>";
    }).join("");
    ["offrande", "dime"].forEach(function (bloc) {
      h += lignes.map(function (l) {
        if (l.entete) return '<div class="cel tete n"><span>' + (bloc === "dime" ? "Dîme" : "Offrande") + '</span><small>(nombre)</small></div>';
        if (l.section) return '<div class="cel section"></div>';
        if (l.total) return '<div class="cel total n" id="' + prefixe + (bloc === "dime" ? "_td" : "_to") + '">0 F</div>';
        rang++;
        var v = detail && detail[bloc] && detail[bloc][l.cle] ? detail[bloc][l.cle] : "";
        return '<div class="cel n"><input inputmode="numeric" autocomplete="off" enterkeyhint="' + (rang === nbCases ? "done" : "next") + '" aria-label="' + (bloc === "dime" ? "Dîme" : "Offrande") + " : " + esc(l.lib) + '" data-bloc="' + bloc + '" data-cle="' + l.cle + '" class="' + prefixe + '" value="' + esc(v) + '"' + (lectureSeule ? " disabled" : "") + "></div>";
      }).join("");
    });
    return h + "</div></div>";
  }
  function lireGrille(prefixe) {
    var d = { offrande: {}, dime: {} };
    Array.prototype.forEach.call(document.querySelectorAll("input." + prefixe), function (i) {
      var n = Math.round(Number(i.value) || 0);
      if (n) d[i.getAttribute("data-bloc")][i.getAttribute("data-cle")] = n;
    });
    return d;
  }
  function brancherGrille(prefixe, auChangement) {
    function maj() {
      var t = C.totalBilletage(lireGrille(prefixe));
      document.getElementById(prefixe + "_to").textContent = fmt(t.offrande);
      document.getElementById(prefixe + "_td").textContent = fmt(t.dime);
      if (auChangement) auChangement(t);
    }
    var cases = Array.prototype.slice.call(document.querySelectorAll("input." + prefixe));
    cases.forEach(function (i, n) {
      i.oninput = maj;
      i.addEventListener("keydown", function (e) {
        if (e.key !== "Enter" && e.keyCode !== 13) return;
        e.preventDefault(); // Entrée n'enregistre et n'efface jamais rien : elle déplace seulement le curseur.
        var suivante = cases[n + 1];
        if (suivante) { suivante.focus(); return; }
        i.blur(); // dernière case des dîmes : on ferme le clavier et on montre le bouton, sans le toucher
        var bouton = document.getElementById(prefixe === "bg" ? "b_ok" : "c_pv");
        if (bouton) bouton.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      i.addEventListener("focus", function () {
        setTimeout(function () { try { if (document.activeElement === i) i.select(); } catch (e) {} }, 0);
        setTimeout(function () { // laisser le clavier s'ouvrir, puis vérifier que la case reste visible
          if (document.activeElement !== i) return;
          var r = i.getBoundingClientRect(), haut = window.visualViewport ? window.visualViewport.height : window.innerHeight;
          if (r.top < 60 || r.bottom > haut - 12) i.scrollIntoView({ block: "center" });
        }, 300);
      });
    });
    maj();
  }

  function vueBilletage() {
    var p = parametres();
    var h = '<section class="carte"><h2>Billetage</h2>';
    if (!peutSaisir()) { contenu.innerHTML = h + "<p>Lecture seule : la saisie est faite par la personne désignée.</p>" + listeBilletages() + "</section>"; return; }
    h += '<div class="ligne"><div><label>Date</label><input id="b_date" type="date" value="' + aujourdhui() + '"></div>' +
      '<div><label>Culte</label><select id="b_type"><option value="dimanche">Dimanche (dîmes et offrandes, quote-part)</option><option value="soir">Culte en semaine (offrandes, sans quote-part)</option></select></div></div>';
    h += '<div class="personnes"><h3>Qui a compté ? (un nom par ligne)</h3><div id="b_compteurs">' +
      [1, 2, 3].map(function (i) { return champCompteur(i); }).join("") + '</div>' +
      '<button class="secondaire" id="b_plus" type="button">+ Ajouter un compteur</button>' +
      '<h3>Saisi par (personne qui enregistre la fiche)</h3><input id="b_saisi" autocomplete="off" placeholder="Votre nom" value="' + esc(dernierSaisi()) + '"></div>';
    h += grilleBilletage("bg", null, false);
    h += '<div class="chiffres" style="margin-top:12px">' + '<div class="chiffre"><div class="lib">Total compté</div><div class="val" id="b_tot">0 F</div></div>' +
      '<div class="chiffre"><div class="lib">Quote-part (' + Math.round(p.quotePartTaux * 100) + ' %)</div><div class="val" id="b_qp">0 F</div></div></div>';
    h += '<button class="principal" id="b_ok">Enregistrer le billetage</button><div id="msgB"></div></section>';
    h += '<section class="carte"><h2>Billetages enregistrés</h2>' + listeBilletages() + "</section>";
    contenu.innerHTML = h;
    function majTotaux(t) {
      document.getElementById("b_tot").textContent = fmt(t.total);
      var soir = val("b_type") === "soir";
      document.getElementById("b_qp").textContent = soir ? "Aucune" : fmt(C.quotePart(t.total, p.quotePartTaux, p.quotePartArrondi));
    }
    brancherGrille("bg", majTotaux);
    document.getElementById("b_plus").onclick = function () {
      var z = document.getElementById("b_compteurs"), n = z.querySelectorAll("input").length + 1;
      z.insertAdjacentHTML("beforeend", champCompteur(n)); z.lastChild.focus();
    };
    document.getElementById("b_type").onchange = function () { majTotaux(C.totalBilletage(lireGrille("bg"))); };
    document.getElementById("b_ok").onclick = function () {
      var detail = lireGrille("bg");
      var t = C.totalBilletage(detail);
      if (!t.total) { message("msgB", "Le billetage est vide.", "erreur"); return; }
      var compteurs = [].map.call(document.querySelectorAll("#b_compteurs input"), function (e) { return e.value.trim(); }).filter(function (n) { return n; });
      var saisiPar = val("b_saisi").trim();
      if (!compteurs.length) { message("msgB", "Indiquez au moins une personne qui a compté (une par ligne).", "erreur"); return; }
      if (!saisiPar) { message("msgB", "Indiquez qui enregistre la fiche (Saisi par).", "erreur"); return; }
      try { localStorage.setItem("compta_eglise_saisi_par_v1", saisiPar); } catch (e) {}
      var type = val("b_type");
      if (type === "soir") {
        var fusion = Object.assign({}, detail.offrande);
        Object.keys(detail.dime).forEach(function (k) { fusion[k] = (fusion[k] || 0) + detail.dime[k]; });
        detail = { offrande: fusion, dime: {} };
      }
      var b = { id: C.nouvelId("B"), date: val("b_date"), type: type, detail: detail, comptePar: compteurs.join(", "), compteurs: compteurs, saisiPar: saisiPar, taux: p.quotePartTaux, arrondi: p.quotePartArrondi };
      enregistrer("billetage", b.date, b, C.ecrituresBilletage(b), "msgB", vueBilletage);
    };
  }

  function champCompteur(i) { return '<input class="b_compteur" autocomplete="off" placeholder="Compteur ' + i + '">'; }
  function dernierSaisi() { try { return localStorage.getItem("compta_eglise_saisi_par_v1") || ""; } catch (e) { return ""; } }
  // Compteurs d'un billetage : la liste (nouvelle fiche) ou le texte à virgules (anciennes fiches).
  function compteursDe(b) {
    var l = b.compteurs && b.compteurs.length ? b.compteurs : String(b.comptePar || "").split(/[,;]/);
    return l.map(function (n) { return String(n).trim(); }).filter(function (n) { return n; });
  }

  function listeBilletages() {
    var l = operations("billetage").slice().reverse();
    if (!l.length) return '<p class="petit">Aucun billetage pour le moment.</p>';
    return "<table><tr><th>Date</th><th>Culte</th><th class=\"n\">Dîmes</th><th class=\"n\">Offrandes</th><th>Compté par</th></tr>" + l.map(function (o) {
      var t = C.totalBilletage(o.donnees.detail);
      return '<tr class="' + (annulee(o.id) ? "annulee" : "") + '"><td>' + dateFr(o.date) + "</td><td>" + (o.donnees.type === "soir" ? "Semaine" : "Dimanche") + '</td><td class="n">' + fmt(t.dime) + '</td><td class="n">' + fmt(t.offrande) + "</td><td>" + esc(compteursDe(o.donnees).join(", ")) + (o.donnees.saisiPar ? '<br><span class="petit">saisi par ' + esc(o.donnees.saisiPar) + "</span>" : "") + "</td></tr>";
    }).join("") + "</table>";
  }

  // ---------- Contrôle et procès-verbal ----------
  function vueControle() {
    var l = operations("billetage").filter(function (o) { return !annulee(o.id); }).slice().reverse();
    var h = '<section class="carte ecran-seul"><h2>Contrôle du billetage et procès-verbal</h2>';
    if (!l.length) { contenu.innerHTML = h + "<p>Aucun billetage enregistré.</p></section>"; return; }
    h += '<label>Billetage à contrôler</label><select id="c_sel">' + l.map(function (o) {
      return '<option value="' + esc(o.id) + '">' + dateFr(o.date) + " – " + (o.donnees.type === "soir" ? "culte en semaine" : "dimanche") + " – " + fmt(C.totalBilletage(o.donnees.detail).total) + "</option>";
    }).join("") + "</select>";
    h += '<p class="petit">Saisissez le recomptage fait par l\'équipe. L\'appli compare coupure par coupure avec ce qui a été enregistré.</p>';
    h += '<div id="c_grille"></div><div id="c_res"></div>';
    h += '<button class="principal" id="c_pv">Imprimer le procès-verbal</button></section><div id="pv" class="pv"></div>';
    contenu.innerHTML = h;
    function choisir() {
      var op = l.filter(function (o) { return o.id === val("c_sel"); })[0];
      document.getElementById("c_grille").innerHTML = grilleBilletage("rc", null, false);
      brancherGrille("rc", function () {
        var c = C.controleBilletage(op.donnees.detail, lireGrille("rc"));
        var r = document.getElementById("c_res");
        if (c.conforme) r.innerHTML = '<div class="message ok">Le recomptage correspond au billetage enregistré.</div>';
        else r.innerHTML = '<div class="message erreur">Écart total : ' + fmt(c.ecartMontant) + "</div><table><tr><th>Bloc</th><th>Coupure</th><th class=\"n\">Enregistré</th><th class=\"n\">Recompté</th><th class=\"n\">Écart</th></tr>" + c.ecarts.map(function (e) {
          return "<tr><td>" + (e.bloc === "dime" ? "Dîme" : "Offrande") + "</td><td>" + libCoupure(e.coupure) + '</td><td class="n">' + e.enregistre + '</td><td class="n">' + e.recompte + '</td><td class="n ecart">' + (e.ecart > 0 ? "+" : "") + e.ecart + "</td></tr>";
        }).join("") + "</table>";
      });
    }
    document.getElementById("c_sel").onchange = choisir;
    var dernierDimanche = l.filter(function (o) { return o.donnees.type !== "soir"; })[0];
    if (dernierDimanche) document.getElementById("c_sel").value = dernierDimanche.id;
    choisir();
    document.getElementById("c_pv").onclick = function () {
      var op = l.filter(function (o) { return o.id === val("c_sel"); })[0];
      document.getElementById("pv").innerHTML = procesVerbal(op);
      window.print();
    };
  }
  function libCoupure(cle) { return (cle.charAt(0) === "b" ? "Billet de " : "Pièce de ") + Number(cle.slice(1)).toLocaleString("fr-FR") + " F"; }

  function procesVerbal(op) {
    var p = parametres(), b = op.donnees, t = C.totalBilletage(b.detail);
    var lg = S.logo();
    var h = (lg ? '<img class="pv-logo" alt="Logo de l\'église" src="' + lg + '">' : "") + "<h2>Procès-verbal de billetage – " + esc(p.nomEglise) + "</h2><p>Culte du " + dateFr(op.date) + (b.type === "soir" ? " (culte en semaine)" : " (dimanche)") + ". Compté par : " + esc(compteursDe(b).join(", ")) + "." + (b.saisiPar ? " Saisi par : " + esc(b.saisiPar) + "." : "") + "</p>";
    h += '<table><tr><th>Coupure</th><th class="n">Offrande (nb)</th><th class="n">Offrande (F)</th><th class="n">Dîme (nb)</th><th class="n">Dîme (F)</th></tr>';
    P.coupures.billets.map(function (v) { return "b" + v; }).concat(P.coupures.pieces.map(function (v) { return "p" + v; })).forEach(function (cle) {
      var v = Number(cle.slice(1)), no = (b.detail.offrande || {})[cle] || 0, nd = (b.detail.dime || {})[cle] || 0;
      h += "<tr><td>" + libCoupure(cle) + '</td><td class="n">' + no + '</td><td class="n">' + fmt(no * v) + '</td><td class="n">' + nd + '</td><td class="n">' + fmt(nd * v) + "</td></tr>";
    });
    h += '<tr class="total"><td>Total</td><td></td><td class="n">' + fmt(t.offrande) + '</td><td></td><td class="n">' + fmt(t.dime) + "</td></tr></table>";
    var lignes = S.etat.ecritures.filter(function (e) { return e.date === op.date && (e.ref === op.id && e.type === "quote_part" || e.type === "depense" && e.mode === "dimanche") && !annulee(e.ref); });
    h += "<h3>Dépenses du jour</h3><table><tr><th>Libellé</th><th>Pièce</th><th class=\"n\">Montant</th></tr>";
    var totD = 0;
    lignes.forEach(function (e) { totD += e.montant; h += "<tr><td>" + esc(e.libelle) + "</td><td>" + esc(e.piece || "") + '</td><td class="n">' + fmt(e.montant) + "</td></tr>"; });
    h += '<tr class="total"><td colspan="2">Total des dépenses</td><td class="n">' + fmt(totD) + "</td></tr></table>";
    h += "<h3>Résultat du jour</h3><table><tr><td>Total compté</td><td class=\"n\">" + fmt(t.total) + "</td></tr><tr><td>Dépenses du jour</td><td class=\"n\">" + fmt(totD) + '</td></tr><tr class="total"><td>Reste du jour</td><td class="n">' + fmt(t.total - totD) + "</td></tr>";
    h += "<tr><td>Solde de caisse après ce culte</td><td class=\"n\">" + fmt(C.soldes(S.etat.ecritures, op.date)["571"]) + "</td></tr></table>";
    h += "<p>Nous, soussignés, reconnaissons l'exactitude du billetage et des dépenses ci-dessus.</p><div class=\"signatures\">" +
      compteursDe(b).concat(["Gestionnaire financier"]).map(function (n) { return "<div>" + esc(n.trim()) + "<br>Signature :</div>"; }).join("") + "</div>";
    return h;
  }

  // ---------- Dépenses ----------
  function vueDepenses() {
    var h = '<section class="carte"><h2>Dépenses</h2>';
    if (!peutSaisir()) { contenu.innerHTML = h + "<p>Lecture seule.</p></section>" + sectionDernieres("depense"); return; }
    h += '<label>Type de dépense</label><select id="d_mode"><option value="dimanche">Dépense du dimanche</option><option value="fonctionnement">Charge de fonctionnement (assurance, réparations…)</option>' + (sansSalaires() ? "" : '<option value="fin_de_mois">Soutiens de fin de mois</option>') + '</select><div id="d_form"></div><div id="msgD"></div></section>';
    contenu.innerHTML = h + sectionDernieres("depense");
    document.getElementById("d_mode").onchange = formDepense;
    formDepense();
  }

  // Choix de la poche quand la dépense est payée par le compte à part.
  function blocPoche() { return '<div id="d_poche_bloc" hidden><label>Poche</label><select id="d_poche"></select><div class="petit" id="d_poche_reste"></div></div>'; }
  function brancherPoche() {
    var sel = document.getElementById("d_moyen"), bloc = document.getElementById("d_poche_bloc"), ps = document.getElementById("d_poche");
    if (!sel || !bloc) return;
    function maj() {
      var noms = pochesActives(), sp = soldesPoches();
      var opts = noms.slice(); if ((sp[""] || 0) > 0) opts.push("");
      bloc.hidden = !(sel.value === "apart" && noms.length);
      if (bloc.hidden) return;
      var garde = ps.value;
      ps.innerHTML = opts.map(function (n) { return '<option value="' + esc(n) + '">' + esc(libPoche(n)) + " (" + fmt(sp[n] || 0) + ")</option>"; }).join("");
      if (opts.indexOf(garde) >= 0) ps.value = garde;
    }
    sel.addEventListener("change", maj); maj();
  }
  // Vérifie la poche avant d'enregistrer : null si rien à vérifier, texte d'erreur si elle ne suffit pas.
  function verifierPoche(moyen, total) {
    var bloc = document.getElementById("d_poche_bloc");
    if (moyen !== "apart" || !bloc || bloc.hidden) return { poche: null };
    var p = val("d_poche"), sp = soldesPoches(), reste = sp[p] || 0;
    if (total > reste) return { erreur: "Rien n'est enregistré : il reste " + fmt(reste) + " dans la poche « " + libPoche(p) + " » (" + fmt(C.soldes(S.etat.ecritures)["5381"] || 0) + " en tout sur « " + compteAPart().nom + " »). Choisissez une autre poche ou faites d'abord une mise de côté pour celle-ci." };
    return { poche: p };
  }
  function resteDansPoche(p) { return function () { return "Reste dans la poche « " + libPoche(p) + " » : " + fmt(soldesPoches()[p] || 0) + "."; }; }
  function noterPoche(d, ecr, poche) {
    if (poche === null) return;
    d.poche = poche; d.poches = {};
    ecr.forEach(function (e) { if (e.credit === "5381") d.poches[e.id] = poche; });
  }

  function optionsCategories(mode) {
    return P.depenses.filter(function (c) { return c.modes.indexOf(mode) >= 0 && !c.auto && !c.masque && !(estAdjoint() && CATEGORIES_RESERVEES[c.code]); }).map(function (c) { return '<option value="' + c.code + '">' + esc(c.libelle) + "</option>"; }).join("");
  }

  function formDepense() {
    var mode = val("d_mode"), f = document.getElementById("d_form");
    if (mode === "fin_de_mois") {
      var soutiens = lignesListe(parametres().soutiens);
      var h = '<div class="ligne"><div><label>Date du paiement</label><input id="d_date" type="date" value="' + aujourdhui() + '"></div><div><label>Payé par</label><select id="d_moyen">' + optionsPayePar() + '</select></div>' + blocPoche() + '</div>';
      if (!soutiens.length) h += '<div class="message info">Ajoutez la liste des soutiens dans l\'écran Paramètres.</div>';
      h += "<table><tr><th>Payer</th><th>Bénéficiaire</th><th>Soutien</th><th class=\"n\">Montant (F)</th></tr>" + soutiens.map(function (s, i) {
        var cat = C.categorie(s[1]) ? s[1] : "AUTRES";
        return '<tr><td><input type="checkbox" class="d_coche" data-i="' + i + '" checked></td><td>' + esc(s[0]) + "</td><td>" + esc(C.categorie(cat).libelle) + '</td><td class="n"><input class="d_mt" inputmode="numeric" data-montant data-i="' + i + '" value="' + esc(s[2]) + '" style="width:120px;text-align:right"></td></tr>';
      }).join("") + "</table>";
      h += '<button class="principal" id="d_ok">Enregistrer les soutiens cochés</button>';
      f.innerHTML = h;
      document.getElementById("d_ok").onclick = function () {
        var date = val("d_date"), moyen = val("d_moyen"), ecr = [], liste = [];
        Array.prototype.forEach.call(document.querySelectorAll(".d_coche"), function (c) {
          if (!c.checked) return;
          var i = Number(c.getAttribute("data-i")), s = soutiens[i];
          var mt = Math.round(Number(document.querySelector('.d_mt[data-i="' + i + '"]').value.replace(/\s/g, "")) || 0);
          if (!mt) return;
          var cat = C.categorie(s[1]) ? s[1] : "AUTRES";
          liste.push({ beneficiaire: s[0], categorie: cat, montant: mt });
          ecr = ecr.concat(C.ecrituresDepense({ date: date, mode: "fin_de_mois", categorie: cat, beneficiaire: s[0], montant: mt, moyen: moyen }));
        });
        if (!ecr.length) { message("msgD", "Aucun soutien coché.", "erreur"); return; }
        var vp = verifierPoche(moyen, ecr.reduce(function (t, e) { return t + e.montant; }, 0));
        if (vp.erreur) { message("msgD", vp.erreur, "erreur"); return; }
        var don = { mode: "fin_de_mois", moyen: moyen, lignes: liste };
        noterPoche(don, ecr, vp.poche);
        enregistrer("depense", date, don, ecr, "msgD", vueDepenses, vp.poche === null ? null : resteDansPoche(vp.poche));
      };
      brancherPoche();
      return;
    }
    f.innerHTML = '<div class="ligne"><div><label>Date</label><input id="d_date" type="date" value="' + aujourdhui() + '"></div>' +
      '<div><label>Catégorie</label><select id="d_cat">' + optionsCategories(mode) + "</select></div>" +
      '<div id="d_extra" hidden></div>' +
      '<div><label>Bénéficiaire ou objet</label><input id="d_ben"></div>' +
      '<div><label>Montant (F)</label><input id="d_mt" inputmode="numeric" data-montant></div>' +
      '<div><label>Payé par</label><select id="d_moyen">' + optionsPayePar() + '</select></div>' + blocPoche() +
      '<div><label>N° de pièce justificative</label><input id="d_piece"></div></div><div id="d_assur_calc"></div><button class="principal" id="d_ok">Enregistrer la dépense</button>';
    // Noms de départements déjà écrits, repris comme suggestions (évite deux orthographes).
    var departements = [];
    operations("depense").forEach(function (o) { var d = o.donnees || {}; if (d.departement && departements.indexOf(d.departement) < 0) departements.push(d.departement); });
    departements.sort();
    var chaines = [];
    operations("depense").forEach(function (o) { var d = o.donnees || {}; if (d.chaine && chaines.indexOf(d.chaine) < 0) chaines.push(d.chaine); });
    chaines.sort();
    function extra() {
      var c = C.categorie(val("d_cat")) || {}, e = document.getElementById("d_extra"), lb = document.getElementById("d_ben").previousElementSibling;
      lb.textContent = c.departement || c.chaine ? "Objet (facultatif)" : "Bénéficiaire ou objet";
      if (c.departement) {
        e.hidden = false;
        e.innerHTML = '<label>Nom du département</label><input id="d_dep" list="d_dep_liste" autocomplete="off" placeholder="Ex. : Chorale"><datalist id="d_dep_liste">' +
          departements.map(function (n) { return '<option value="' + esc(n) + '">'; }).join("") + "</datalist>";
      } else if (c.chaine) {
        e.hidden = false;
        e.innerHTML = '<label>Nom de la chaîne de télévision</label><input id="d_chaine" list="d_chaine_liste" autocomplete="off" placeholder="Nom de la chaîne"><datalist id="d_chaine_liste">' +
          chaines.map(function (n) { return '<option value="' + esc(n) + '">'; }).join("") + "</datalist>";
      } else if (c.periode) {
        e.hidden = false;
        var liste = c.code === "ASSURP" ? lignesListe(parametres().assurancesListe) : [];
        e.innerHTML = (liste.length ? '<label>Assurance payée</label><select id="d_assur"><option value="">Toutes les assurances</option>' + liste.map(function (a) { return '<option value="' + esc(a[0]) + '">' + esc(a[0]) + "</option>"; }).join("") + "</select>" : "") +
          '<label>Période payée (facultatif)</label><select id="d_per"><option value="">—</option><option>Mensuel</option><option>Trimestriel</option><option>Semestriel</option><option>Annuel</option></select>' +
          '<label>Début de la période (facultatif)</label><input id="d_per_debut" type="date">';
      } else if (c.precision) {
        e.hidden = false;
        e.innerHTML = '<label>Précisez la dépense (obligatoire)</label><input id="d_prec" placeholder="Ex. : achat de bâches">';
      } else { e.hidden = true; e.innerHTML = ""; }
      calcAssur(true);
    }
    // Assurance des pasteurs : montant de chaque période d'après Paramètres, comparé à l'argent disponible.
    var PERIODES = [["Trimestriel", "Trimestre", 3], ["Semestriel", "Semestre", 6], ["Annuel", "Année", 12]];
    function calcAssur(preremplir) {
      var z = document.getElementById("d_assur_calc"), c = C.categorie(val("d_cat")) || {};
      if (!z) return;
      if (c.code !== "ASSURP" || !document.getElementById("d_assur")) { z.innerHTML = ""; return; }
      var nom = val("d_assur"), moyen = val("d_moyen"), dispo, ou;
      var bp = document.getElementById("d_poche_bloc");
      if (moyen === "apart" && bp && !bp.hidden) { dispo = soldesPoches()[val("d_poche")] || 0; ou = "la poche « " + libPoche(val("d_poche")) + " »"; }
      else { var cpt = { caisse: "571", banque: "5211", apart: "5381" }[moyen] || "571"; dispo = C.soldes(S.etat.ecritures)[cpt] || 0; ou = moyen === "apart" ? "« " + compteAPart().nom + " »" : "la " + (moyen || "caisse"); }
      var r1 = montantAssurances(nom, 1);
      if (!r1.pasteurs) { z.innerHTML = '<div class="message info">Aucun calcul : dans Paramètres, donnez une durée à ' + (nom ? "« " + esc(nom) + " »" : "chaque assurance") + " et cochez les personnes qui y ont droit.</div>"; return; }
      z.innerHTML = '<table class="assur-calc"><tr><th>Période</th><th class="n">À payer</th><th>Avec ' + esc(ou) + ' (<span class="nw">' + fmt(dispo) + "</span>)</th></tr>" + PERIODES.map(function (pe) {
        var t = montantAssurances(nom, pe[2]).total, reste = dispo - t;
        return "<tr><td>" + pe[1] + '</td><td class="n">' + fmt(t) + "</td><td>" + (reste >= 0 ? '<span class="ok">possible, reste <span class="nw">' + fmt(reste) + "</span></span>" : '<span class="ecart">manque <span class="nw">' + fmt(-reste) + "</span></span>") + "</td></tr>";
      }).join("") + '</table><p class="petit">Calcul d\'après Paramètres (montant par personne × personnes cochées' + (r1.sansDuree ? ", assurances sans durée non comptées" : "") + ") : à vérifier avec l'avis de l'assureur. Le montant reste modifiable.</p>";
      if (preremplir) {
        var pe = PERIODES.filter(function (x) { return x[0] === val("d_per"); })[0];
        if (pe) { var mt = document.getElementById("d_mt"); mt.value = String(montantAssurances(nom, pe[2]).total); mt.dispatchEvent(new Event("input", { bubbles: true })); formaterMontants(document.getElementById("d_form")); }
      }
    }
    document.getElementById("d_form").addEventListener("change", function (ev) {
      var id = ev.target && ev.target.id;
      if (id === "d_per" || id === "d_assur") calcAssur(true); else if (id === "d_moyen" || id === "d_poche") calcAssur(false);
    });
    document.getElementById("d_cat").onchange = extra; extra();
    document.getElementById("d_ok").onclick = function () {
      var c = C.categorie(val("d_cat")) || {};
      var d = { date: val("d_date"), mode: mode, categorie: val("d_cat"), beneficiaire: val("d_ben"), montant: num("d_mt"), moyen: val("d_moyen"), piece: val("d_piece") };
      if (c.chaine) {
        var ch = val("d_chaine").trim().replace(/\s+/g, " ");
        if (!ch) { message("msgD", "Écrivez le nom de la chaîne de télévision.", "erreur"); return; }
        chaines.forEach(function (n) { if (n.toLowerCase() === ch.toLowerCase()) ch = n; });
        d.chaine = ch; d.beneficiaire = ch + (val("d_ben").trim() ? " (" + val("d_ben").trim() + ")" : "");
      }
      if (c.periode) { d.periode = val("d_per"); d.periodeDebut = val("d_per_debut"); if (document.getElementById("d_assur")) d.assurNom = val("d_assur"); }
      if (c.precision) {
        d.precision = val("d_prec").trim();
        if (!d.precision) { message("msgD", "Précisez la dépense : écrivez de quoi il s'agit.", "erreur"); return; }
      }
      if (c.departement) {
        var dep = val("d_dep").trim().replace(/\s+/g, " ");
        if (!dep) { message("msgD", "Écrivez le nom du département soutenu.", "erreur"); return; }
        departements.forEach(function (n) { if (n.toLowerCase() === dep.toLowerCase()) dep = n; });
        d.departement = dep; d.beneficiaire = dep + (val("d_ben").trim() ? " (" + val("d_ben").trim() + ")" : "");
      }
      if (!d.montant) { message("msgD", "Indiquez le montant.", "erreur"); return; }
      var vp = verifierPoche(d.moyen, d.montant);
      if (vp.erreur) { message("msgD", vp.erreur, "erreur"); return; }
      var ecr = C.ecrituresDepense(d);
      noterPoche(d, ecr, vp.poche);
      enregistrer("depense", d.date, d, ecr, "msgD", vueDepenses, vp.poche === null ? null : resteDansPoche(vp.poche));
    };
    brancherPoche();
  }

  function lignesListe(texte) {
    return String(texte || "").split(/\n/).map(function (l) { return l.split(";").map(function (x) { return x.trim(); }); }).filter(function (l) { return l[0]; });
  }

  function sectionDernieres(type) {
    var l = S.etat.ecritures.filter(function (e) { return e.type === type; }).slice(-15).reverse();
    if (!l.length) return "";
    return '<section class="carte"><h2>Dernières saisies</h2><table><tr><th>Date</th><th>Libellé</th><th class="n">Montant</th></tr>' + l.map(function (e) {
      return '<tr class="' + (annulee(e.ref) ? "annulee" : "") + '"><td>' + dateFr(e.date) + "</td><td>" + esc(e.libelle) + '</td><td class="n">' + fmt(e.montant) + "</td></tr>";
    }).join("") + "</table></section>";
  }

  // ---------- Caisse et banque ----------
  function vueBanque() {
    var s = C.soldes(S.etat.ecritures);
    var ap = compteAPart();
    var h = '<section class="carte"><h2>Caisse et banque</h2><div class="chiffres">' + chiffre("Caisse", s["571"]) + chiffre("Banque", s["5211"]) + chiffre("Épargne", s["521E"]) + (ap.actif ? chiffre(ap.nom, s["5381"]) : "") + "</div>" + tableauPoches();
    var poches = ap.actif ? pochesActives() : [];
    function libMouv(k) { return C.MOUVEMENTS[k].libelle.replace("le compte à part", "« " + ap.nom + " »").replace("du compte à part", "de « " + ap.nom + " »"); }
    if (peutSaisir()) {
      h += '<div class="ligne"><div><label>Date</label><input id="m_date" type="date" value="' + aujourdhui() + '"></div>' +
        '<div><label>Mouvement</label><select id="m_nat">' + Object.keys(C.MOUVEMENTS).filter(function (k) { return (ap.actif || !C.MOUVEMENTS[k].aPart) && !(estAdjoint() && MOUVEMENTS_RESERVES[k]); }).map(function (k) { return '<option value="' + k + '">' + esc(libMouv(k)) + "</option>"; }).join("") + "</select></div>" +
        '<div id="m_mt_bloc"><label>Montant (F)</label><input id="m_mt" inputmode="numeric" data-montant></div><div><label>Note ou n° de bordereau</label><input id="m_note"></div></div>' +
        (poches.length ? '<div id="m_poches" hidden><p class="petit">Montant par poche : remplissez seulement les poches concernées, puis enregistrez une seule fois.</p>' + champsPoches("m_pp") + "</div>" : "") +
        '<button class="principal" id="m_ok">Enregistrer le mouvement</button><div id="msgM"></div>';
    }
    h += '<p class="petit">Contrôle chaque mois : le solde Banque ci-dessus doit être égal au solde du relevé bancaire.' + (ap.actif ? " Le solde « " + esc(ap.nom) + " » doit être égal à celui du livret ou du relevé de ce compte." : "") + '</p></section>';
    contenu.innerHTML = h + sectionDernieres("mouvement");
    function parPoche() { return poches.length && C.MOUVEMENTS[val("m_nat")] && C.MOUVEMENTS[val("m_nat")].aPart; }
    function basculer() {
      var bp = document.getElementById("m_poches"); if (!bp) return;
      bp.hidden = !parPoche(); document.getElementById("m_mt_bloc").hidden = parPoche();
    }
    var sel = document.getElementById("m_nat"); if (sel) { sel.addEventListener("change", basculer); basculer(); }
    var b = document.getElementById("m_ok");
    if (b) b.onclick = function () {
      var m = { date: val("m_date"), nature: val("m_nat"), montant: num("m_mt"), note: val("m_note") };
      if (C.MOUVEMENTS[m.nature] && C.MOUVEMENTS[m.nature].aPart) m.libelle = libMouv(m.nature);
      if (parPoche()) {
        var lp = lirePoches("m_pp");
        if (!lp.length) { message("msgM", "Indiquez le montant d'au moins une poche.", "erreur"); return; }
        if (m.nature === "depuis_compte_part") {
          var sp = soldesPoches(), trop = lp.filter(function (x) { return x.montant > (sp[x.poche] || 0); })[0];
          if (trop) { message("msgM", "Rien n'est enregistré : la poche « " + trop.poche + " » n'a que " + fmt(sp[trop.poche] || 0) + ".", "erreur"); return; }
        }
        var ecr = [], map = {};
        m.lignes = lp; m.montant = lp.reduce(function (t, x) { return t + x.montant; }, 0);
        lp.forEach(function (x) {
          var e = C.ecrituresMouvement({ date: m.date, nature: m.nature, montant: x.montant, note: m.note, libelle: m.libelle + " – " + x.poche })[0];
          map[e.id] = x.poche; ecr.push(e);
        });
        m.poches = map;
        enregistrer("mouvement", m.date, m, ecr, "msgM", vueBanque, function () { return lp.length + " poche(s), " + fmt(m.montant) + " en tout."; });
        return;
      }
      if (!m.montant) { message("msgM", "Indiquez le montant.", "erreur"); return; }
      enregistrer("mouvement", m.date, m, C.ecrituresMouvement(m), "msgM", vueBanque);
    };
  }

  // ---------- Salaires ----------
  // Salaires : tous les salariés de Paramètres sur une liste, chacun avec son montant et « Payé par »,
  // validés en une fois. Une opération par personne (annulable seule dans le Journal).
  function vueSalaires() {
    var p = parametres(), pasteurs = lignesListe(p.pasteurs), sansRet = {};
    lignesListe(p.sansRetenues).forEach(function (x) { sansRet[x[0].toLowerCase()] = true; });
    var h = '<section class="carte"><h2>Salaires des salariés de l\'église</h2><div class="message info">L\'appli calcule et suit les montants dus à la CNPS et aux impôts ; les déclarations restent à faire par l\'église. Taux à confirmer auprès de la CNPS.</div>';
    if (peutSaisir()) {
      h += '<div class="ligne"><div><label>Mois payé</label><input id="s_mois" type="month" value="' + aujourdhui().slice(0, 7) + '"></div>' +
        '<div><label>Date du paiement</label><input id="s_date" type="date" value="' + aujourdhui() + '"></div></div>';
      if (!pasteurs.length) h += '<div class="message info">Ajoutez la liste des salariés de l\'église dans l\'écran Paramètres.</div>';
      else h += '<p class="petit">Décochez une personne qu\'on ne paie pas ce mois-ci. Le salaire brut vient de Paramètres et reste modifiable.</p><div id="s_liste" class="liste-salaires"></div><div id="s_calc"></div>' +
        '<button class="principal" id="s_ok">Enregistrer les salaires cochés</button><div id="msgS"></div>';
    }
    contenu.innerHTML = h + "</section>" + sectionDernieres("salaire");
    if (!peutSaisir() || !pasteurs.length) return;
    // Mode de paiement retenu pour chaque salarié sur cet appareil (banque par défaut).
    var CLE_MOYEN = "compta_eglise_moyen_salaire_v1", moyens = {};
    try { moyens = JSON.parse(localStorage.getItem(CLE_MOYEN) || "{}") || {}; } catch (e) { moyens = {}; }
    // Salaires déjà enregistrés (non annulés) pour un mois : nom -> date du paiement.
    function dejaPayes(mois) {
      var r = {};
      operations("salaire").forEach(function (o) { var d = o.donnees || {}; if (!annulee(o.id) && (d.mois || String(o.date).slice(0, 7)) === mois) r[d.pasteur] = o.date; });
      return r;
    }
    function lignes() {
      var deja = dejaPayes(val("s_mois"));
      document.getElementById("s_liste").innerHTML = pasteurs.map(function (x, i) {
        var dp = deja[x[0]], sr = !!sansRet[x[0].toLowerCase()];
        return '<div class="ligne-salaire' + (sr ? " sans-retenues" : "") + '" data-i="' + i + '">' +
          '<label class="sal-nom"><input type="checkbox" class="s_coche"' + (dp ? "" : " checked") + "> <strong>" + esc(x[0]) + "</strong>" + (x[2] ? ' <span class="petit">(' + esc(x[2]) + ")</span>" : "") + "</label>" +
          (dp ? '<div class="sal-deja">Déjà payé pour ce mois (' + dateFr(dp) + ")</div>" : "") +
          '<div class="sal-champs"><div><label>Salaire brut (F)</label><input class="s_brut" inputmode="numeric" data-montant value="' + esc(x[1] && x[1] !== "0" ? x[1] : "") + '"></div>' +
          (sr ? '<div><label>ITS retenu (F)</label><input class="s_its" inputmode="numeric" data-montant value="0" disabled></div>' : '<div><label>ITS retenu (F)</label><input class="s_its" inputmode="numeric" data-montant value="0"></div>') +
          '<div><label>Payé par</label><select class="s_moyen"><option value="banque">Banque</option><option value="caisse"' + (moyens[x[0]] === "caisse" ? " selected" : "") + ">Caisse</option></select></div>" +
          '<div><label>Montant réellement remis (F)</label><input class="s_remis" inputmode="numeric" data-montant></div></div>' +
          '<div class="sal-ecart petit"></div>' +
          (sr ? '<div class="sal-sansret petit">Retenues non calculées (ni ITS, ni CNPS) : non soumis aux retenues dans Paramètres.</div>' : "") +
          '<div class="sal-net petit"></div></div>';
      }).join("");
      formaterMontants(document.getElementById("s_liste"));
      calc();
    }
    function lire() {
      return [].map.call(document.querySelectorAll("#s_liste .ligne-salaire"), function (l) {
        var x = pasteurs[Number(l.getAttribute("data-i"))];
        return { l: l, nom: x[0], sr: !!sansRet[x[0].toLowerCase()], coche: l.querySelector(".s_coche").checked, brut: Math.round(Number(l.querySelector(".s_brut").value.replace(/[\s.]/g, "")) || 0),
          its: Math.round(Number(l.querySelector(".s_its").value.replace(/[\s.]/g, "")) || 0),
          remisTouche: l.querySelector(".s_remis").hasAttribute("data-touche"), remis: Math.round(Number(l.querySelector(".s_remis").value.replace(/[\s.]/g, "")) || 0), moyen: l.querySelector(".s_moyen").value === "caisse" ? "caisse" : "banque", deja: !!l.querySelector(".sal-deja") };
      });
    }
    function calc() {
      var t = { banque: 0, caisse: 0, its: 0, cnps: 0, charges: 0, n: 0, sr: 0, remis: 0, reste: 0, plus: 0 };
      lire().forEach(function (r) {
        var c = C.calculSalaire(r.brut, r.its, p, r.sr);
        // « Montant réellement remis » : suit le net calculé tant qu'on ne l'a pas changé à la main.
        var champ = r.l.querySelector(".s_remis");
        if (!r.remisTouche) { champ.value = r.brut ? String(c.net) : ""; formaterCase(champ, false); r.remis = c.net; }
        r.l.querySelector(".sal-net").textContent = r.brut ? "Net calculé : " + fmt(c.net) + (r.sr ? "" : " (brut − ITS − part CNPS)") : "";
        var ec = r.brut ? r.remis - c.net : 0, z = r.l.querySelector(".sal-ecart");
        z.className = "sal-ecart petit" + (ec ? " ecart" : "");
        z.textContent = !ec ? "" : ec < 0 ? "Remis " + fmt(-ec) + " de moins que le net : ce reste sera noté dû au salarié." :
          "Remis " + fmt(ec) + " de plus que le net : noté en charge de l'église, à confirmer (charge ou avance à récupérer). L'ITS et la CNPS restent dus en entier.";
        if (r.coche && r.brut) { t.remis += r.remis; t.reste += Math.max(0, -ec); t.plus += Math.max(0, ec); }
        r.l.classList.toggle("decoche", !r.coche);
        if (!r.coche || !r.brut) return;
        t.n++; t[r.moyen] += r.remis; t.its += c.its; t.cnps += c.cnpsSalarie; t.charges += c.chargesEglise; if (r.sr) t.sr += c.brut;
      });
      document.getElementById("s_calc").innerHTML = '<table style="margin-top:12px"><tr><th colspan="2">' + t.n + " salaire(s) coché(s)</th></tr>" +
        "<tr><td>Remis, sortie de la banque</td><td class=\"n\">" + fmt(t.banque) + "</td></tr><tr><td>Remis, sortie de la caisse</td><td class=\"n\">" + fmt(t.caisse) + "</td></tr>" +
        (t.reste ? "<tr><td>Reste dû aux salariés</td><td class=\"n\">" + fmt(t.reste) + "</td></tr>" : "") +
        (t.plus ? "<tr><td>Versé au-delà du net (à confirmer)</td><td class=\"n\">" + fmt(t.plus) + "</td></tr>" : "") +
        "<tr><td>ITS dû aux impôts</td><td class=\"n\">" + fmt(t.its) + "</td></tr><tr><td>Parts dues à la CNPS (salariés + église)</td><td class=\"n\">" + fmt(t.cnps + t.charges) + "</td></tr>" +
        (t.sr ? "<tr><td>Dont salaires sans retenues calculées</td><td class=\"n\">" + fmt(t.sr) + "</td></tr>" : "") + "</table>";
    }
    document.getElementById("s_mois").onchange = lignes;
    document.getElementById("s_liste").addEventListener("input", function (ev) { if (ev.target.classList.contains("s_remis")) ev.target.setAttribute("data-touche", "1"); calc(); });
    document.getElementById("s_liste").addEventListener("change", calc);
    lignes();
    var enCours = false, confirmeDoubles = "";
    document.getElementById("s_ok").onclick = function () {
      if (enCours) return;
      var date = val("s_date"), mois = val("s_mois"), rs = lire().filter(function (r) { return r.coche; });
      if (!rs.length) { message("msgS", "Aucun salaire coché.", "erreur"); return; }
      var sansMontant = rs.filter(function (r) { return !r.brut; })[0];
      if (sansMontant) { message("msgS", "Indiquez le salaire brut de " + sansMontant.nom + ", ou décochez cette personne.", "erreur"); return; }
      var doubles = rs.filter(function (r) { return r.deja; }).map(function (r) { return r.nom; });
      if (doubles.length && confirmeDoubles !== doubles.join("|") + "|" + mois) {
        confirmeDoubles = doubles.join("|") + "|" + mois;
        message("msgS", "Rien n'est enregistré : " + doubles.join(", ") + " a (ont) déjà un salaire pour ce mois. Décochez cette personne, ou touchez encore « Enregistrer les salaires cochés » pour payer un deuxième salaire.", "erreur");
        return;
      }
      confirmeDoubles = "";
      // Préparer toutes les opérations, puis vérifier caisse et banque pour l'ensemble : tout ou rien.
      var lots = rs.map(function (r) {
        var its = r.sr ? 0 : r.its;
        var sal = { date: date, mois: mois, pasteur: r.nom, brut: r.brut, its: its, taux: p, moyen: r.moyen, sansRetenues: r.sr, remis: r.remis };
        var dn = { date: date, mois: mois, pasteur: r.nom, brut: r.brut, its: its, moyen: r.moyen, remis: r.remis };
        if (r.sr) dn.sansRetenues = true;
        var op = { id: C.nouvelId("O"), date: date, type: "salaire", donnees: dn };
        var ecr = C.ecrituresSalaire(sal); ecr.forEach(function (e) { e.ref = op.id; });
        return { r: r, op: op, ecr: ecr };
      });
      var apres = C.soldes(S.etat.ecritures.concat([].concat.apply([], lots.map(function (x) { return x.ecr; }))));
      var manque = [["571", "la caisse"], ["5211", "la banque"]].filter(function (c) { return (apres[c[0]] || 0) < 0 && lots.some(function (x) { return x.ecr.some(function (e) { return e.credit === c[0]; }); }); })[0];
      if (manque) { message("msgS", "Rien n'est enregistré : le solde de " + manque[1] + " deviendrait négatif (" + fmt(apres[manque[0]]) + "). Vérifiez les montants, ou payez une partie par l'autre moyen.", "erreur"); return; }
      enCours = true; document.getElementById("s_ok").disabled = true;
      lots.forEach(function (x) { moyens[x.r.nom] = x.r.moyen; });
      try { localStorage.setItem(CLE_MOYEN, JSON.stringify(moyens)); } catch (e) {}
      // Chaque salaire part dans la file de l'appareil avant tout envoi : une coupure ne perd rien,
      // et le script ignore une opération reçue deux fois (même identifiant).
      Promise.all(lots.map(function (x) { return S.enregistrer(x.op, x.ecr); })).then(function () {
        bandeau(); vueSalaires();
        var noms = lots.map(function (x) { return x.r.nom; }).join(", ");
        var etat = S.etat.horsLigne && S.etat.enAttente ? " Pas de connexion : ils sont gardés sur cet appareil et partiront au classeur au retour du réseau." : (S.etat.erreur ? " " + S.etat.erreur : "");
        message("msgS", lots.length + " salaire(s) enregistré(s), une opération par personne dans le Journal : " + noms + "." + etat, S.etat.erreur || S.etat.horsLigne ? "info" : "ok");
      }).catch(function (err) {
        enCours = false; document.getElementById("s_ok").disabled = false;
        message("msgS", err.message || String(err), "erreur");
      });
    };
  }

  // ---------- Dons et legs ----------
  function vueDons() {
    var h = '<section class="carte ecran-seul"><h2>Dons et legs</h2>';
    if (peutSaisir()) {
      h += '<div class="ligne"><div><label>Date</label><input id="g_date" type="date" value="' + aujourdhui() + '"></div>' +
        '<div><label>Donateur</label><input id="g_don"></div>' +
        '<div><label>Forme</label><select id="g_forme"><option value="argent">En argent</option><option value="nature">En nature (véhicule, terrain, bâtiment…)</option></select></div>' +
        '<div id="g_moyen_bloc"><label>Reçu en</label><select id="g_moyen"><option value="caisse">Caisse</option><option value="banque">Banque</option></select></div>' +
        '<div id="g_immo_bloc" style="display:none"><label>Bien reçu</label><select id="g_immo">' + P.immobilisations.map(function (i) { return '<option value="' + i.code + '">' + esc(i.libelle) + "</option>"; }).join("") + "</select></div>" +
        '<div><label>Montant ou valeur (F)</label><input id="g_mt" inputmode="numeric" data-montant></div>' +
        '<div><label>Description du bien</label><input id="g_desc"></div>' +
        '<div><label>Origine des fonds</label><input id="g_orig"></div>' +
        '<div><label>Conditions ou affectation</label><input id="g_cond"></div></div>' +
        '<button class="principal" id="g_ok">Enregistrer le don ou legs</button><div id="msgG"></div>';
    }
    h += '<button class="secondaire" id="g_print">Imprimer le registre des donateurs</button></section>';
    h += '<section class="carte">' + registreDonateurs() + "</section>";
    contenu.innerHTML = h;
    var forme = document.getElementById("g_forme");
    if (forme) forme.onchange = function () {
      var n = forme.value === "nature";
      document.getElementById("g_immo_bloc").style.display = n ? "" : "none";
      document.getElementById("g_moyen_bloc").style.display = n ? "none" : "";
    };
    var b = document.getElementById("g_ok");
    if (b) b.onclick = function () {
      var d = { date: val("g_date"), donateur: val("g_don"), forme: val("g_forme"), moyen: val("g_moyen"), immobilisation: val("g_immo"), montant: num("g_mt"), description: val("g_desc"), origine: val("g_orig"), conditions: val("g_cond") };
      if (!d.donateur || !d.montant) { message("msgG", "Indiquez le donateur et le montant ou la valeur.", "erreur"); return; }
      enregistrer("don", d.date, d, C.ecrituresDon(d), "msgG", vueDons);
    };
    document.getElementById("g_print").onclick = function () { window.print(); };
  }

  function registreDonateurs() {
    var p = parametres(), l = operations("don");
    var h = "<h2>Registre des donateurs – " + esc(p.nomEglise) + "</h2>";
    if (!l.length) return h + '<p class="petit">Aucun don ou legs enregistré.</p>';
    h += "<table><tr><th>N°</th><th>Date</th><th>Donateur</th><th>Forme</th><th class=\"n\">Montant ou valeur</th><th>Origine des fonds</th><th>Conditions</th></tr>";
    l.forEach(function (o, i) {
      var d = o.donnees;
      h += '<tr class="' + (annulee(o.id) ? "annulee" : "") + '"><td>' + (i + 1) + "</td><td>" + dateFr(o.date) + "</td><td>" + esc(d.donateur) + "</td><td>" + (d.forme === "nature" ? "Nature : " + esc(d.description || d.immobilisation) : "Argent") + '</td><td class="n">' + fmt(d.montant) + "</td><td>" + esc(d.origine) + "</td><td>" + esc(d.conditions) + "</td></tr>";
    });
    return h + '</table><p class="petit">À recopier dans le registre papier coté et paraphé, signé par le représentant légal.</p>';
  }

  // ---------- Journal ----------
  var MOIS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  function moisEnLettres(m) { var a = String(m || "").split("-"); var i = Number(a[1]) - 1; return MOIS_FR[i] ? MOIS_FR[i] + " " + a[0] : esc(m); }
  function vueJournal() {
    var mois = aujourdhui().slice(0, 7);
    var h = '<section class="carte"><h2 class="ecran-seul">Journal</h2><div class="ligne ecran-seul"><div><label>Mois</label><input id="j_mois" type="month" value="' + mois + '"></div></div><div id="j_tete" class="imprime-seul"></div><div id="j_liste"></div><div id="msgJ" class="ecran-seul"></div></section>';
    if (peutTout()) h += blocEcritureLibre();
    contenu.innerHTML = h;
    function lister() {
      var m = val("j_mois");
      var l = S.etat.ecritures.filter(function (e) { return e.date.slice(0, 7) === m; });
      var vus = {};
      var lg = S.logo(), p = parametres(), nbAnn = 0;
      var t = '<table class="journal"><thead><tr><th>Date</th><th>Libellé</th><th>Débit</th><th>Crédit</th><th class="n">Montant</th><th class="ecran-seul"></th></tr></thead><tbody>';
      l.forEach(function (e) {
        var bouton = "";
        if (peutSaisir() && e.type !== "annulation" && e.type !== "reserve" && !annulee(e.ref) && !vus[e.ref]) { bouton = '<button class="danger" data-ref="' + esc(e.ref) + '">Annuler l\'opération</button>'; vus[e.ref] = true; }
        var ann = annulee(e.ref) && e.type !== "annulation";
        if (ann) nbAnn++;
        t += '<tr class="' + (ann ? "annulee" : "") + '"><td>' + dateFr(e.date) + "</td><td>" + esc(e.libelle) + (ann ? '<span class="imprime-seul"> (annulée)</span>' : "") + '</td><td title="' + esc(C.libelleCompte(e.debit)) + '">' + esc(e.debit) + '</td><td title="' + esc(C.libelleCompte(e.credit)) + '">' + esc(e.credit) + '</td><td class="n">' + fmt(e.montant) + '</td><td class="ecran-seul">' + bouton + "</td></tr>";
      });
      t += "</tbody></table>";
      document.getElementById("j_tete").innerHTML = (lg ? '<img class="pv-logo" alt="Logo de l\'église" src="' + lg + '">' : "") +
        "<h2>Journal – " + esc(p.nomEglise) + "</h2><p>Mois de " + moisEnLettres(m) + " · " + l.length + " écriture" + (l.length > 1 ? "s" : "") + " · imprimé le " + dateFr(aujourdhui()) + "</p>" +
        (nbAnn ? '<p class="petit">Les lignes marquées « (annulée) » ont été annulées ; leur contre-passation figure dans le journal à la date de l\'annulation.</p>' : "");
      if (!l.length) t = '<p class="petit">Aucune écriture ce mois-ci.</p>';
      document.getElementById("j_liste").innerHTML = t + '<div class="ecran-seul"><button class="secondaire" id="j_print">Imprimer le journal</button> <button class="secondaire" id="j_csv">Exporter le journal (CSV pour Excel)</button> <button class="secondaire" id="j_sauv">Télécharger une sauvegarde complète</button></div>';
      Array.prototype.forEach.call(document.querySelectorAll("#j_liste button.danger"), function (b) {
        b.onclick = function () {
          var motif = prompt("Motif de l'annulation (obligatoire) :");
          if (!motif) return;
          var ref = b.getAttribute("data-ref");
          var ecr = C.ecrituresAnnulation(S.etat.ecritures, ref, aujourdhui(), motif);
          var op = { id: C.nouvelId("A"), date: aujourdhui(), type: "annulation", donnees: { ref: ref, motif: motif } };
          // Une annulation ne doit pas laisser un compte (ou une poche) en négatif : l'argent a pu être dépensé depuis.
          var apres = S.etat.ecritures.concat(ecr), sa = C.soldes(apres), noms = { "571": "la caisse", "5211": "la banque", "521E": "l'épargne", "5381": "« " + compteAPart().nom + " »" };
          var neg = Object.keys(noms).filter(function (c) { return (sa[c] || 0) < 0 && ecr.some(function (e) { return e.credit === c; }); })[0];
          if (neg) { message("msgJ", "Rien n'est annulé : le solde de " + noms[neg] + " deviendrait négatif (" + fmt(sa[neg]) + "). L'argent a sans doute déjà été utilisé : enregistrez plutôt un mouvement de correction.", "erreur"); return; }
          var spA = C.soldesPoches(apres, S.etat.operations), pn = Object.keys(spA).filter(function (k) { return k && spA[k] < 0 && !(soldesPoches()[k] < 0); })[0];
          if (pn) { message("msgJ", "Rien n'est annulé : la poche « " + pn + " » deviendrait négative (" + fmt(spA[pn]) + "). Son argent a déjà été utilisé.", "erreur"); return; }
          S.enregistrer(op, ecr).then(function () { bandeau(); lister(); message("msgJ", "Opération annulée par contre-passation.", "ok"); }).catch(function (err) { message("msgJ", err.message, "erreur"); });
        };
      });
      document.getElementById("j_print").onclick = function () { window.print(); };
      document.getElementById("j_csv").onclick = function () { telecharger("journal-" + m + ".csv", csvJournal(l), "text/csv"); };
      document.getElementById("j_sauv").onclick = function () { faireSauvegarde(); };
    }
    document.getElementById("j_mois").onchange = lister;
    brancherEcritureLibre(lister);
    lister();
  }

  // ---------- Grand livre et balance (AUDCIF, art. 19) ----------
  var periodeLivres = null;
  function vueLivres() {
    var p = parametres(), an = String(p.annee);
    var per = periodeLivres || { debut: an + "-01-01", fin: an + "-12-31", compte: "" };
    var h = '<section class="carte"><h2 class="ecran-seul">Grand livre et balance</h2>' +
      '<p class="petit ecran-seul">Tirés des écritures du journal, en partie double. Présentation à faire valider par un comptable.</p>' +
      (sansSalaires() ? '<div class="message info ecran-seul">Avec cette clé, les salaires, cotisations et soutiens par personne ne sont pas détaillés : ils sont regroupés dans les comptes 6619 et 4719. Les totaux restent justes.</div>' : "") +
      '<div class="ligne ecran-seul"><div><label>Du</label><input id="l_debut" type="date" value="' + per.debut + '"></div><div><label>Au</label><input id="l_fin" type="date" value="' + per.fin + '"></div></div>' +
      '<div id="l_tete" class="imprime-seul"></div><h2>Balance générale des comptes</h2><div id="l_balance"></div>' +
      '<h2>Grand livre</h2><div class="ecran-seul"><label>Compte</label><select id="l_compte"></select></div><div id="l_gl"></div>' +
      '<div class="ecran-seul"><button class="secondaire" id="l_print">Imprimer la balance et le grand livre</button> <button class="secondaire" id="l_csv_b">Exporter la balance (CSV pour Excel)</button> <button class="secondaire" id="l_csv_g">Exporter le grand livre (CSV pour Excel)</button></div></section>';
    contenu.innerHTML = h;
    function sd(v) { return v ? fmt(Math.abs(v)) + (v > 0 ? " D" : " C") : "0"; }
    function m(v) { return v ? fmt(v) : ""; }
    function afficher() {
      per = periodeLivres = { debut: val("l_debut"), fin: val("l_fin"), compte: val("l_compte") || per.compte };
      if (!per.debut || !per.fin || per.debut > per.fin) { document.getElementById("l_balance").innerHTML = '<div class="message erreur">Choisissez une période valable.</div>'; return; }
      var b = C.balance(S.etat.ecritures, per.debut, per.fin), gl = C.grandLivre(S.etat.ecritures, per.debut, per.fin), t = b.totaux;
      var lg = S.logo();
      document.getElementById("l_tete").innerHTML = (lg ? '<img class="pv-logo" alt="Logo de l\'église" src="' + lg + '">' : "") +
        "<h2>Balance et grand livre – " + esc(p.nomEglise) + "</h2><p>Du " + dateFr(per.debut) + " au " + dateFr(per.fin) + " · imprimé le " + dateFr(aujourdhui()) + "</p>";
      var tb = '<table class="balance"><thead><tr><th rowspan="2">Compte</th><th rowspan="2">Libellé</th><th colspan="2" class="c">Solde à l\'ouverture</th><th colspan="2" class="c">Mouvements de la période</th><th colspan="2" class="c">Solde au ' + dateFr(per.fin) + '</th></tr>' +
        '<tr><th class="n">Débit</th><th class="n">Crédit</th><th class="n">Débit</th><th class="n">Crédit</th><th class="n">Débit</th><th class="n">Crédit</th></tr></thead><tbody>' +
        b.lignes.map(function (l) { return "<tr><td>" + esc(l.compte) + "</td><td>" + esc(l.libelle) + '</td><td class="n">' + m(l.ouvD) + '</td><td class="n">' + m(l.ouvC) + '</td><td class="n">' + m(l.mD) + '</td><td class="n">' + m(l.mC) + '</td><td class="n">' + m(l.finD) + '</td><td class="n">' + m(l.finC) + "</td></tr>"; }).join("") +
        '<tr class="total"><td></td><td>Totaux</td><td class="n">' + fmt(t.ouvD) + '</td><td class="n">' + fmt(t.ouvC) + '</td><td class="n">' + fmt(t.mD) + '</td><td class="n">' + fmt(t.mC) + '</td><td class="n">' + fmt(t.finD) + '</td><td class="n">' + fmt(t.finC) + "</td></tr></tbody></table>" +
        (b.lignes.length ? (b.equilibree ? '<p class="petit">Balance équilibrée : total des débits = total des crédits, dans chaque paire de colonnes.</p>' : '<div class="message erreur">Balance déséquilibrée : vérifiez les saisies.</div>') : '<p class="petit">Aucune écriture sur cette période.</p>');
      document.getElementById("l_balance").innerHTML = tb;
      var sel = document.getElementById("l_compte");
      sel.innerHTML = '<option value="">Tous les comptes</option>' + gl.map(function (g) { return '<option value="' + esc(g.compte) + '"' + (g.compte === per.compte ? " selected" : "") + ">" + esc(g.compte + " – " + g.libelle) + "</option>"; }).join("");
      var gs = gl.filter(function (g) { return !per.compte || g.compte === per.compte; });
      document.getElementById("l_gl").innerHTML = gs.map(function (g) {
        return '<h3>' + esc(g.compte) + " – " + esc(g.libelle) + '</h3><table class="grand-livre"><thead><tr><th>Date</th><th>Libellé</th><th>Contrepartie</th><th class="n">Débit</th><th class="n">Crédit</th><th class="n">Solde</th></tr></thead><tbody>' +
          '<tr><td>' + dateFr(per.debut) + '</td><td>Solde à l\'ouverture</td><td></td><td></td><td></td><td class="n">' + sd(g.ouverture) + "</td></tr>" +
          g.lignes.map(function (l) { return "<tr><td>" + dateFr(l.date) + "</td><td>" + esc(l.libelle) + (l.piece ? " (pièce " + esc(l.piece) + ")" : "") + '</td><td title="' + esc(C.libelleCompte(l.contrepartie)) + '">' + esc(l.contrepartie) + '</td><td class="n">' + m(l.debit) + '</td><td class="n">' + m(l.credit) + '</td><td class="n">' + sd(l.solde) + "</td></tr>"; }).join("") +
          '<tr class="total"><td></td><td>Totaux de la période</td><td></td><td class="n">' + fmt(g.totalDebit) + '</td><td class="n">' + fmt(g.totalCredit) + '</td><td class="n">' + sd(g.solde) + "</td></tr></tbody></table>";
      }).join("");
    }
    document.getElementById("l_debut").onchange = afficher;
    document.getElementById("l_fin").onchange = afficher;
    document.getElementById("l_compte").onchange = function () { per.compte = val("l_compte"); periodeLivres = per; afficher(); };
    document.getElementById("l_print").onclick = function () { window.print(); };
    function csv(lignes) { return "\ufeff" + lignes.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n"); }
    document.getElementById("l_csv_b").onclick = function () {
      var b = C.balance(S.etat.ecritures, per.debut, per.fin), r = [["Compte", "Libellé", "Ouverture débit", "Ouverture crédit", "Mouvements débit", "Mouvements crédit", "Solde débit", "Solde crédit"]];
      b.lignes.forEach(function (l) { r.push([l.compte, l.libelle, l.ouvD, l.ouvC, l.mD, l.mC, l.finD, l.finC]); });
      r.push(["", "Totaux", b.totaux.ouvD, b.totaux.ouvC, b.totaux.mD, b.totaux.mC, b.totaux.finD, b.totaux.finC]);
      telecharger("balance-" + per.debut + "-au-" + per.fin + ".csv", csv(r), "text/csv");
    };
    document.getElementById("l_csv_g").onclick = function () {
      var r = [["Compte", "Libellé du compte", "Date", "Libellé", "Pièce", "Contrepartie", "Débit", "Crédit", "Solde (positif = débiteur)"]];
      C.grandLivre(S.etat.ecritures, per.debut, per.fin).forEach(function (g) {
        r.push([g.compte, g.libelle, per.debut, "Solde à l'ouverture", "", "", "", "", g.ouverture]);
        g.lignes.forEach(function (l) { r.push([g.compte, g.libelle, l.date, l.libelle, l.piece, l.contrepartie, l.debit, l.credit, l.solde]); });
      });
      telecharger("grand-livre-" + per.debut + "-au-" + per.fin + ".csv", csv(r), "text/csv");
    };
    afficher();
  }

  // ---------- Écriture libre (clé de saisie seulement) ----------
  // Pour le comptable : comptes au choix, plusieurs lignes au débit et au crédit, total équilibré.
  // Modèles d'écritures de fin d'exercice. Comptes 408, 476, 477 : plan SYSCOHADA révisé (classe 4).
  // Un compte laissé vide est à choisir (le compte de la charge ou du produit concerné).
  var MODELES_LIBRES = [
    { code: "charge_a_payer", titre: "Charge à payer (facture pas encore reçue)", libelle: "Charge à payer : ",
      lignes: [["", "D", "Compte de la charge (6…)"], ["408", "C"]],
      aide: "La dépense appartient à cette année, mais la facture arrivera plus tard. Au débit, le compte de la charge : la dépense compte dans l'année. Au crédit, 408 : l'église doit cette somme au fournisseur." },
    { code: "paiement_charge_a_payer", titre: "Paiement d'une charge à payer", libelle: "Paiement de la charge à payer : ",
      lignes: [["408", "D"], ["571", "C"]],
      aide: "La facture attendue est payée. Au débit, 408 : la dette disparaît. Au crédit, la caisse (571) ou la banque (5211) : l'argent sort. La charge, elle, a déjà été comptée l'an dernier." },
    { code: "charge_avance", titre: "Charge payée d'avance (part de l'année suivante)", libelle: "Charge constatée d'avance : ",
      lignes: [["476", "D"], ["", "C", "Compte de la charge (6…)"]],
      aide: "Une partie d'une dépense payée cette année concerne l'année suivante (par exemple une assurance). Au crédit, le compte de la charge : cette part sort des charges de l'année. Au débit, 476 : elle attend l'année suivante." },
    { code: "produit_avance", titre: "Produit reçu d'avance (part de l'année suivante)", libelle: "Produit constaté d'avance : ",
      lignes: [["", "D", "Compte du produit (7…)"], ["477", "C"]],
      aide: "Une somme reçue cette année concerne l'année suivante (par exemple un loyer payé d'avance). Au débit, le compte du produit : cette part sort des ressources de l'année. Au crédit, 477 : elle attend l'année suivante." },
    { code: "reclassement", titre: "Corriger un compte mal choisi (reclassement)", libelle: "Reclassement : ",
      lignes: [["", "D", "Bon compte"], ["", "C", "Compte choisi par erreur"]],
      aide: "Un montant a été passé dans le mauvais compte. Au débit, le bon compte ; au crédit, le compte choisi par erreur, du même montant. La caisse et la banque ne bougent pas." }
  ];
  function blocEcritureLibre() {
    var comptes = Object.keys(P.comptes).filter(function (c) { return c !== "4719" && c !== "6619"; }).sort();
    return '<details class="carte ecran-seul" id="j_libre_bloc"><summary><strong>Passer une écriture libre (comptes au choix)</strong></summary>' +
      '<p class="petit">Pour une écriture que les autres écrans ne font pas : charges à payer en fin d\'année, correction, reclassement… Choisissez les comptes dans la liste ou tapez un numéro. Le total des débits doit égaler le total des crédits.</p>' +
      '<datalist id="j_comptes">' + comptes.map(function (c) { return '<option value="' + esc(c + " – " + C.libelleCompte(c)) + '">'; }).join("") + "</datalist>" +
      '<label>Modèle (facultatif)</label><select id="l_modele"><option value="">Écriture sans modèle</option>' + MODELES_LIBRES.map(function (m) { return '<option value="' + m.code + '">' + esc(m.titre) + "</option>"; }).join("") + '</select><div id="l_aide" class="message info" hidden></div>' +
      '<div class="ligne"><div><label>Date</label><input id="l_date" type="date" value="' + aujourdhui() + '"></div><div><label>N° de pièce</label><input id="l_piece"></div></div>' +
      '<label>Libellé</label><input id="l_lib" placeholder="Ex. : Facture d\'électricité de décembre, reçue en janvier">' +
      '<div class="liste-libre"><div class="entetes-libre"><span>Compte</span><span>Débit (F)</span><span>Crédit (F)</span><span></span></div><div id="l_lignes">' + ligneLibre() + ligneLibre() + '</div></div>' +
      '<button class="secondaire" type="button" id="l_plus">+ Ajouter une ligne</button><div id="l_tot" class="petit"></div>' +
      '<button class="principal" id="l_ok">Enregistrer l\'écriture</button><div id="msgL"></div></details>';
  }
  function ligneLibre() {
    return '<div class="ligne-libre"><input class="ll_compte" list="j_comptes" aria-label="Compte" placeholder="Compte"><input class="ll_d" inputmode="numeric" data-montant aria-label="Débit" placeholder="Débit"><input class="ll_c" inputmode="numeric" data-montant aria-label="Crédit" placeholder="Crédit"><button class="retirer" type="button" aria-label="Retirer cette ligne">✕</button></div>';
  }
  function brancherEcritureLibre(apres) {
    var z = document.getElementById("l_lignes"); if (!z) return;
    function code(v) { return String(v || "").trim().split(/\s/)[0].toUpperCase(); }
    function lire() {
      return [].map.call(z.querySelectorAll(".ligne-libre"), function (l) {
        return { compte: code(l.querySelector(".ll_compte").value), debit: Math.round(Number(l.querySelector(".ll_d").value.replace(/[\s.]/g, "")) || 0), credit: Math.round(Number(l.querySelector(".ll_c").value.replace(/[\s.]/g, "")) || 0) };
      });
    }
    function totaux(garderMessage) {
      var d = 0, c = 0; lire().forEach(function (l) { d += l.debit; c += l.credit; });
      var ml = document.getElementById("msgL"); if (ml && garderMessage !== true) ml.innerHTML = ""; // un ancien message ne doit pas rester après une correction
      document.getElementById("l_tot").innerHTML = "Débits : <strong>" + fmt(d) + "</strong> · Crédits : <strong>" + fmt(c) + "</strong>" + (d !== c ? ' · <span class="ecart">Écart : ' + fmt(Math.abs(d - c)) + "</span>" : (d ? " · équilibrée" : ""));
    }
    z.addEventListener("input", totaux);
    ["l_lib", "l_date", "l_piece"].forEach(function (id) { document.getElementById(id).addEventListener("input", function () { document.getElementById("msgL").innerHTML = ""; }); });
    z.addEventListener("click", function (ev) { if (ev.target.classList.contains("retirer")) { ev.target.closest(".ligne-libre").remove(); if (!z.querySelector(".ligne-libre")) z.insertAdjacentHTML("beforeend", ligneLibre()); totaux(); } });
    document.getElementById("l_plus").onclick = function () { z.insertAdjacentHTML("beforeend", ligneLibre()); totaux(); };
    // Un modèle remplit le libellé, les comptes connus et l'explication ; les montants restent à taper.
    document.getElementById("l_modele").onchange = function () {
      var m = MODELES_LIBRES.filter(function (x) { return x.code === val("l_modele"); })[0], aide = document.getElementById("l_aide");
      if (!m) { aide.hidden = true; return; }
      aide.hidden = false; aide.textContent = m.aide;
      document.getElementById("l_lib").value = m.libelle;
      z.innerHTML = m.lignes.map(function () { return ligneLibre(); }).join("");
      [].forEach.call(z.querySelectorAll(".ligne-libre"), function (l, i) {
        var x = m.lignes[i], c = l.querySelector(".ll_compte");
        c.value = x[0] ? x[0] + " – " + C.libelleCompte(x[0]) : ""; if (x[2]) c.placeholder = x[2];
      });
      totaux();
    };
    totaux();
    document.getElementById("l_ok").onclick = function () {
      var lignes = lire().filter(function (l) { return l.compte || l.debit || l.credit; });
      var inconnu = lignes.filter(function (l) { return l.compte && (l.compte === "4719" || l.compte === "6619" || !(P.comptes[l.compte] || /^[1-8][0-9A-Z]{1,7}$/.test(l.compte))); })[0];
      if (inconnu) { message("msgL", "Compte « " + inconnu.compte + " » refusé : choisissez-le dans la liste ou tapez un numéro du plan de comptes.", "erreur"); return; }
      var d = { date: val("l_date"), libelle: val("l_lib"), piece: val("l_piece"), lignes: lignes }, ecr;
      try { ecr = C.ecrituresLibre(d); } catch (err) { message("msgL", err.message, "erreur"); return; }
      enregistrer("ecriture_libre", d.date, d, ecr, "msgL", function () {
        z.innerHTML = ligneLibre() + ligneLibre(); document.getElementById("l_lib").value = ""; document.getElementById("l_piece").value = ""; totaux(true);
        var jm = document.getElementById("j_mois"); if (jm) jm.value = d.date.slice(0, 7);
        if (apres) apres();
      }, function () { return "Écriture passée au journal (" + ecr.length + " ligne" + (ecr.length > 1 ? "s" : "") + " débit-crédit)."; });
    };
  }

  function csvJournal(l) {
    var lignes = [["Date", "Libellé", "Compte débité", "Compte crédité", "Montant", "Pièce", "Référence"]];
    l.forEach(function (e) { lignes.push([e.date, e.libelle, e.debit, e.credit, e.montant, e.piece || "", e.ref]); });
    return "\ufeff" + lignes.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n");
  }

  function telecharger(nom, texte, type) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texte], { type: type }));
    a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  }

  // Totaux de l'année par département et par type d'aide sociale (opérations annulées exclues).
  function tableauSoutiens(an) {
    var dep = {}, aides = {}, nD = 0, nA = 0;
    operations("depense").forEach(function (o) {
      if (String(o.date).slice(0, 4) !== String(an) || annulee(o.id)) return;
      var d = o.donnees || {}, l = d.lignes || [d];
      l.forEach(function (x) {
        var c = C.categorie(x.categorie) || {}, mt = Math.round(Number(x.montant) || 0);
        if (c.departement) { var n = x.departement || x.beneficiaire || "?"; dep[n] = (dep[n] || 0) + mt; nD++; }
        if (c.aide) { aides[c.libelle] = (aides[c.libelle] || 0) + mt; nA++; }
      });
    });
    function table(titre, o) {
      var k = Object.keys(o).sort(), t = 0;
      var r = '<h3>' + titre + '</h3><table><tr><th>Nom</th><th class="n">Montant</th></tr>' + k.map(function (n) { t += o[n]; return "<tr><td>" + esc(n) + '</td><td class="n">' + fmt(o[n]) + "</td></tr>"; }).join("");
      return r + '<tr class="total"><td>Total</td><td class="n">' + fmt(t) + "</td></tr></table>";
    }
    if (!nD && !nA) return "";
    return '<section class="carte"><h2>Soutiens aux départements et aides sociales ' + an + "</h2>" + (nD ? table("Par département", dep) : "") + (nA ? table("Aides sociales par type", aides) : "") + "</section>";
  }

  // ---------- États annuels ----------
  var anneeEtats = null;
  function vueEtats() {
    var p = parametres(), an = String(anneeEtats || p.annee), debut = an + "-01-01", fin = an + "-12-31";
    var E = S.etat.ecritures;
    var cr = C.compteDeResultat(E.filter(function (e) { return e.type !== "ouverture"; }), debut, fin);
    var bi = C.bilan(E, fin);
    var fl = C.fluxTresorerie(E, debut, fin);
    var h = '<section class="carte"><h2>États annuels ' + an + " – " + esc(p.nomEglise) + '</h2><p class="petit">Présentation simplifiée à faire valider par un comptable avant tout dépôt.</p>' +
      (sansSalaires() ? '<div class="message info">Avec cette clé, les salaires, cotisations et soutiens par personne ne sont pas affichés : ils sont regroupés par jour, sans noms ni détail par personne (lignes « détail non affiché avec cette clé »). Les soldes, le résultat et le total des dettes restent justes.</div>' : "") + '<div class="ligne ecran-seul"><div><label>Exercice</label><input id="e_an" type="number" value="' + an + '"></div></div><button class="secondaire ecran-seul" id="e_print">Imprimer les états</button></section>';
    h += '<section class="carte"><h2>Compte de résultat (ressources et emplois)</h2>' + tableComptes("Ressources", cr.ressources, cr.totalRessources) + tableComptes("Emplois", cr.emplois, cr.totalEmplois) +
      '<p><strong>' + (cr.resultat >= 0 ? "Excédent" : "Déficit") + " de l'exercice : " + fmt(Math.abs(cr.resultat)) + "</strong></p></section>";
    h += '<section class="carte"><h2>Bilan au 31/12/' + an + "</h2>" + tableComptes("Actif", bi.actif, bi.totalActif) + tableComptes("Fonds et dettes", bi.passif, bi.totalPassif) +
      (bi.equilibre ? '<p class="petit">Bilan équilibré.</p>' : '<div class="message erreur">Bilan déséquilibré : vérifiez les saisies.</div>') + "</section>";
    h += '<section class="carte"><h2>Tableau des flux de trésorerie</h2>' + tableComptes("Encaissements", fl.entrees, fl.totalEntrees) + tableComptes("Décaissements", fl.sorties, fl.totalSorties) +
      "<p>Variation de la trésorerie : <strong>" + fmt(fl.variation) + "</strong></p></section>";
    h += mentionSansRetenues(an);
    h += tableauSoutiens(an);
    var moisL = moisDeLAnnee(E, an);
    h += '<section class="carte"><h2>État des ressources et des dépenses, mois par mois</h2>' + tableRecap(moisL) + "</section>";
    contenu.innerHTML = h;
    document.getElementById("e_an").onchange = function () { anneeEtats = num("e_an"); vueEtats(); };
    document.getElementById("e_print").onclick = function () { window.print(); };
  }

  // Salaires payés sans retenues calculées (salarié non soumis dans Paramètres) : le bilan ne doit pas
  // laisser croire qu'aucune cotisation n'est due.
  function mentionSansRetenues(an) {
    var tot = 0, noms = {};
    operations("salaire").forEach(function (o) {
      var d = o.donnees || {};
      if (d.sansRetenues && String(o.date).slice(0, 4) === an && !annulee(o.id)) { tot += Number(d.brut) || 0; noms[d.pasteur] = true; }
    });
    if (!tot) return "";
    var n = Object.keys(noms).length;
    return '<section class="carte"><h2>Salaires sans retenues calculées</h2><p>' + fmt(tot) + " de salaires versés en " + an + " à " + n + " personne" + (n > 1 ? "s" : "") +
      " sans ITS ni CNPS calculés (non soumis aux retenues dans Paramètres). Cela ne veut pas dire qu'aucune cotisation n'est due : à vérifier avec un comptable.</p></section>";
  }

  function tableComptes(titre, lignes, total) {
    return "<h3>" + esc(titre) + '</h3><table><tr><th>Compte</th><th>Libellé</th><th class="n">Montant</th></tr>' + lignes.map(function (l) {
      return "<tr><td>" + esc(l.compte) + "</td><td>" + esc(l.libelle) + '</td><td class="n">' + fmt(l.montant) + "</td></tr>";
    }).join("") + '<tr class="total"><td></td><td>Total</td><td class="n">' + fmt(total) + "</td></tr></table>";
  }

  // ---------- Accès ----------
  function vueReglages() {
    var cx = S.connexion();
    var h = '<section class="carte"><h2>Accès à l\'appli</h2>';
    h += '<p class="petit">À remplir une fois sur chaque appareil. Le nom, l\'adresse et la clé restent sur cet appareil ; ils ne sont pas dans l\'appli publiée.</p>';
    if (S.modeEssai()) h += '<div class="message info">Mode essai : aucun classeur n\'est branché. Les saisies restent sur cet appareil et ne partiront jamais vers un classeur.</div>';
    if (S.modeLocal()) h += '<div class="message info">Sans Internet : la vraie comptabilité est tenue sur cet appareil seul. Aucun classeur n\'est branché.</div>';
    h += '<label>Nom de l\'église (imprimé sur le procès-verbal, le registre et les états)</label><input id="r_nom" value="' + esc(cx.nom) + '" placeholder="Ex. : Église … de …">' +
      (S.modeLocal() ? '<details class="sous-bloc"><summary>Brancher plutôt un classeur Google</summary>' : "") +
      '<label>Adresse de l\'application web Google (finit par /exec)</label><input id="r_url" inputmode="url" autocomplete="off" value="' + esc(cx.url) + '" placeholder="https://script.google.com/macros/s/…/exec">' +
      '<label>Clé d\'accès (saisie, adjoint ou lecture, donnée par le gestionnaire financier)</label><input id="r_cle" type="password" autocomplete="off" placeholder="' + (S.aUneCle() ? "Clé déjà enregistrée : laisser vide pour la garder" : "") + '">' +
      (S.modeLocal() ? "</details>" : "") +
      '<button class="principal" id="r_ok">Enregistrer sur cet appareil</button>' +
      (!avecClasseur() ? "" : '<button class="secondaire" id="r_essai">Débrancher le classeur et revenir au mode essai</button>') + '<div id="msgR"></div></section>';
    if (S.modeLocal()) {
      h += carteSauvegarde("r");
      h += '<section class="carte"><h2>Recharger une sauvegarde</h2><p class="petit">Pour retrouver la comptabilité sur un nouvel appareil, ou après une panne. Rien n\'est remplacé ni effacé : seules les opérations absentes de cet appareil sont ajoutées, et recharger deux fois le même fichier n\'ajoute rien.</p>' +
        '<label>Fichier de sauvegarde (.json)</label><input type="file" id="r_fichier" accept=".json,application/json"><div id="r_resume"></div><div id="msgF"></div></section>';
      h += '<section class="carte"><h2>Protection des données</h2><div id="r_protege" class="petit">…</div>' +
        '<button class="secondaire" id="r_quitter">Quitter le mode sans Internet</button><div id="msgQ"></div></section>';
    } else {
      var nbLoc = S.donneesSansInternet();
      h += '<section class="carte"><h2>Sans Internet</h2><p class="petit">Pour une église sans Internet : la vraie comptabilité est tenue sur cet appareil seul, sans classeur Google. Internet n\'est nécessaire qu\'une fois, pour installer l\'appli. Les saisies du mode essai ne sont pas reprises.</p>' +
        (nbLoc ? '<div class="message info">Cet appareil garde déjà ' + nbLoc + ' opération(s) tenue(s) sans Internet : elles reviendront.</div>' : "") +
        '<button class="secondaire" id="r_local">Tenir la comptabilité sans Internet sur cet appareil</button></section>';
    }
    var nbEssais = S.essaisPresents();
    if (nbEssais) h += '<section class="carte"><div class="message info">Cet appareil garde encore ' + nbEssais + ' saisie(s) faites en mode essai. Elles ne sont jamais envoyées au classeur de l\'église et n\'apparaissent pas dans ses chiffres.</div><button class="secondaire" id="r_essais">Effacer les essais de cet appareil</button></section>';
    contenu.innerHTML = h;
    var apres = null;
    try { apres = sessionStorage.getItem("compta_eglise_msg_acces"); sessionStorage.removeItem("compta_eglise_msg_acces"); } catch (e) {}
    if (apres) message("msgR", !avecClasseur() ? apres : (S.etat.erreur ? "Classeur non joint : " + S.etat.erreur : S.etat.horsLigne ? apres + " Pas de connexion : la clé sera vérifiée au retour du réseau." : apres + (S.etat.role === "saisie" ? " Clé de saisie acceptée." : S.etat.role === "lecture" ? " Clé de lecture acceptée." : "")), S.etat.erreur ? "erreur" : "ok");
    function recharger(texte) { try { sessionStorage.setItem("compta_eglise_msg_acces", texte); } catch (e) {} location.hash = "#reglages"; location.reload(); }
    var be = document.getElementById("r_essais");
    if (be) be.onclick = function () { if (window.confirm("Effacer les saisies d'essai gardées sur cet appareil ? Le classeur de l'église n'est pas touché.")) { S.effacerEssais(); vueReglages(); message("msgR", "Essais effacés de cet appareil.", "ok"); } };
    var bq = document.getElementById("r_essai");
    if (bq) bq.onclick = function () {
      if (S.etat.enAttente && !window.confirm(S.etat.enAttente + " saisie(s) de ce classeur ne sont pas encore envoyées. Elles resteront gardées pour ce classeur et partiront quand vous le rebrancherez. Continuer ?")) return;
      S.enregistrerConnexion(val("r_nom"), "", ""); recharger("Classeur débranché : cet appareil est en mode essai.");
    };
    var bl = document.getElementById("r_local");
    if (bl) bl.onclick = function () {
      var t = "Tenir la comptabilité sans Internet sur cet appareil ?\n\nTout sera gardé seulement ici : il faudra faire une sauvegarde chaque semaine et la copier sur un autre appareil.";
      if (avecClasseur() && S.etat.enAttente) t += "\n\n" + S.etat.enAttente + " saisie(s) du classeur ne sont pas encore envoyées : elles resteront gardées pour ce classeur.";
      if (!window.confirm(t)) return;
      S.passerSansInternet(val("r_nom"));
      S.protegerStockage().then(function () { recharger("Mode sans Internet : la comptabilité est gardée sur cet appareil. Pensez aux sauvegardes."); }, function () { recharger("Mode sans Internet."); });
    };
    var bqt = document.getElementById("r_quitter");
    if (bqt) bqt.onclick = function () {
      if (!window.confirm("Quitter le mode sans Internet ?\n\nRien n'est effacé : les " + S.etat.operations.length + " opération(s) restent sur cet appareil et reviendront si vous choisissez de nouveau « sans Internet ». L'appli repasse en mode essai.")) return;
      S.quitterSansInternet(val("r_nom")); recharger("Mode sans Internet quitté. Les données sans Internet restent gardées sur cet appareil.");
    };
    var zp = document.getElementById("r_protege");
    if (zp) S.stockageProtege().then(function (ok) {
      zp.innerHTML = ok ? "Le navigateur a promis de ne pas effacer ces données quand l'appareil manque de place." :
        "Le navigateur n'a pas promis de garder ces données : il peut les effacer si l'appareil manque de place, ou si quelqu'un vide les données de Chrome. Installez l'appli sur l'écran d'accueil et ne videz pas les données du navigateur. La sauvegarde copiée sur un autre appareil reste la seule vraie protection.";
    });
    var fi = document.getElementById("r_fichier");
    if (fi) fi.onchange = function () {
      var f = fi.files && fi.files[0]; document.getElementById("r_resume").innerHTML = ""; document.getElementById("msgF").innerHTML = "";
      if (!f) return;
      var lec = new FileReader();
      lec.onerror = function () { message("msgF", "Fichier illisible.", "erreur"); };
      lec.onload = function () {
        var a = S.analyserSauvegarde(String(lec.result || ""));
        if (a.erreur) { message("msgF", a.erreur, "erreur"); fi.value = ""; return; }
        var r = a.resume, nomIci = (S.connexion().nom || "").trim();
        var t = '<div class="message info"><strong>Ce que contient le fichier</strong><br>' +
          (r.nom ? "Église : " + esc(r.nom) + "<br>" : "") + (r.exporteLe ? "Sauvegarde du " + dateHeure(r.exporteLe) + "<br>" : "") +
          r.operations + " opération(s), " + r.ecritures + " écriture(s)" + (r.du ? ", du " + dateFr(r.du) + " au " + dateFr(r.au) : "") + "<br>" +
          "À ajouter sur cet appareil : " + r.nouvellesOperations + " opération(s), " + r.nouvellesEcritures + " écriture(s)</div>";
        var av = [];
        if (r.mode === "essai") av.push("Cette sauvegarde a été faite en mode essai : ce sont peut-être des chiffres d'essai.");
        if (r.nom && nomIci && r.nom.trim().toLowerCase() !== nomIci.toLowerCase()) av.push("Le nom d'église du fichier (" + r.nom + ") n'est pas celui de cet appareil (" + nomIci + ").");
        if (r.dejaSurAppareil && r.nouvellesOperations) av.push("Cet appareil a déjà " + r.dejaSurAppareil + " opération(s) : celles du fichier s'y ajouteront. Si le fichier vient d'une autre église ou d'un autre appareil qui tenait une autre caisse, n'ajoutez pas.");
        if (av.length) t += '<div class="message erreur">' + av.map(esc).join("<br>") + "</div>";
        if (!r.nouvellesOperations && !r.nouvellesEcritures) { t += '<div class="message ok">Tout ce que contient ce fichier est déjà sur cet appareil : rien à ajouter.</div>'; document.getElementById("r_resume").innerHTML = t; fi.value = ""; return; }
        t += '<button class="principal" id="r_ajout">Ajouter ces données à cet appareil</button> <button class="secondaire" id="r_annul">Annuler</button>';
        document.getElementById("r_resume").innerHTML = t;
        document.getElementById("r_annul").onclick = function () { document.getElementById("r_resume").innerHTML = ""; fi.value = ""; };
        document.getElementById("r_ajout").onclick = function () {
          if (!window.confirm("Ajouter " + r.nouvellesOperations + " opération(s) et " + r.nouvellesEcritures + " écriture(s) à cet appareil ?")) return;
          try { var n = a.appliquer(); bandeau(); document.getElementById("r_resume").innerHTML = ""; fi.value = ""; message("msgF", n.operations + " opération(s) et " + n.ecritures + " écriture(s) ajoutées. Vérifiez les soldes sur l'écran d'accueil.", "ok"); }
          catch (e) { message("msgF", e.message, "erreur"); }
        };
      };
      lec.readAsText(f);
    };
    brancherCarteSauvegarde("r", vueReglages);
    document.getElementById("r_ok").onclick = function () {
      var url = val("r_url").trim();
      if (url && S.modeLocal() && !window.confirm("Brancher un classeur Google ? Les " + S.etat.operations.length + " opération(s) tenues sans Internet resteront sur cet appareil et ne partiront pas vers le classeur. Faites d'abord une sauvegarde.")) return;
      if (url !== cx.url && S.etat.enAttente && !window.confirm(S.etat.enAttente + " saisie(s) du classeur actuel ne sont pas encore envoyées. Elles resteront gardées pour ce classeur-là et ne partiront jamais vers le nouveau. Continuer ?")) return;
      var err = S.enregistrerConnexion(val("r_nom"), url, val("r_cle"));
      if (err) { message("msgR", err, "erreur"); return; }
      recharger(url ? "Enregistré sur cet appareil." : "Nom enregistré. Mode essai : aucun classeur branché.");
    };
  }

  var VUES = { accueil: vueAccueil, ouverture: vueOuverture, parametres: vueParametres, billetage: vueBilletage, controle: vueControle, depenses: vueDepenses, banque: vueBanque, salaires: vueSalaires, dons: vueDons, journal: vueJournal, livres: vueLivres, etats: vueEtats, reglages: vueReglages };

  // Installation (PWA) et mises à jour
  function brancherServiceWorker() {
    if (!("serviceWorker" in navigator) || location.protocol === "file:") return;
    // On ne recharge la page que si la personne a demandé la mise à jour :
    // à la première installation, le service worker prend la main sans
    // recharger, pour ne pas effacer une saisie en cours.
    var rechargee = false, majDemandee = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () { if (majDemandee && !rechargee) { rechargee = true; location.reload(); } });
    navigator.serviceWorker.register("sw.js").then(function (reg) {
      function proposer(w) {
        var b = document.getElementById("bandeau");
        var div = document.createElement("div");
        div.className = "maj";
        div.innerHTML = 'Nouvelle version de l\'appli disponible. <button id="maj_ok">Mettre à jour</button>';
        b.appendChild(div);
        document.getElementById("maj_ok").onclick = function () { majDemandee = true; w.postMessage("activer"); };
      }
      if (reg.waiting && navigator.serviceWorker.controller) proposer(reg.waiting);
      reg.addEventListener("updatefound", function () {
        var w = reg.installing;
        w.addEventListener("statechange", function () { if (w.state === "installed" && navigator.serviceWorker.controller) proposer(w); });
      });
      setInterval(function () { reg.update(); }, 60 * 60 * 1000);
    }).catch(function () {});
  }

  // Démarrage
  brancherServiceWorker();
  menu();
  contenu.innerHTML = '<section class="carte"><p>Chargement…</p></section>';
  S.charger().then(function () {
    bandeau();
    if (!S.modeEssai() && !S.aUneCle()) aller("reglages"); else aller((location.hash || "").slice(1) || "accueil");
  });
  window.addEventListener("online", function () { S.charger().then(function () { bandeau(); if (ecranActuel === "accueil") vueAccueil(); }); });
  window.addEventListener("hashchange", function () { var e = (location.hash || "").slice(1); if (e && e !== ecranActuel && VUES[e]) aller(e); });
  window.addEventListener("offline", function () { bandeau(); if (ecranActuel === "accueil") vueAccueil(); });
})();
