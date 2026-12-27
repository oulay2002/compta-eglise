/* Écrans de l'appli. */
(function () {
  var S = window.STOCKAGE, C = window.COMPTA, P = window.PLAN;
  var contenu = document.getElementById("contenu");
  var ecranActuel = "accueil";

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
  function peutSaisir() { return S.etat.role === "saisie"; }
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
  function nommerPart(ecr) { var n = compteAPart().nom; ecr.forEach(function (e) { e.libelle = e.libelle.replace("du compte à part", "de « " + n + " »"); }); return ecr; }
  function optionsPayePar(avecBanqueDabord) {
    var o = avecBanqueDabord ? '<option value="banque">Banque</option><option value="caisse">Caisse</option>' : '<option value="caisse">Caisse</option><option value="banque">Banque</option>';
    var ap = compteAPart();
    return o + (ap.actif ? '<option value="apart">' + esc(ap.nom) + "</option>" : "");
  }

  function operations(type) { return S.etat.operations.filter(function (o) { return o.type === type; }); }
  function annulee(ref) { return C.operationAnnulee(S.etat.ecritures, ref); }

  function enregistrer(type, date, donnees, ecritures, idMessage, apres) {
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
      message(idMessage, S.etat.horsLigne && S.etat.enAttente ? "Enregistré sur cet appareil. Pas de connexion : l'envoi au classeur se fera au retour du réseau." : (S.etat.erreur ? S.etat.erreur : "Enregistré."), S.etat.erreur || S.etat.horsLigne ? "info" : "ok");
    }).catch(function (err) { message(idMessage, err.message || String(err), "erreur"); });
  }

  // ---------- Bandeau et menu ----------
  var ECRANS = [
    ["accueil", "Accueil"], ["billetage", "Billetage"], ["controle", "Contrôle et PV"], ["depenses", "Dépenses"],
    ["banque", "Caisse et banque"], ["salaires", "Salaires"], ["dons", "Dons et legs"], ["journal", "Journal"],
    ["etats", "États annuels"], ["ouverture", "Ouverture"], ["parametres", "Paramètres"], ["reglages", "Accès"]
  ];

  function menu() {
    document.getElementById("menu").innerHTML = ECRANS.map(function (e) {
      return '<button data-ecran="' + e[0] + '" class="' + (e[0] === ecranActuel ? "actif" : "") + '">' + e[1] + "</button>";
    }).join("");
    Array.prototype.forEach.call(document.querySelectorAll("#menu button"), function (b) {
      b.onclick = function () { aller(b.getAttribute("data-ecran")); };
    });
  }

  function bandeau() {
    var t = [];
    if (S.modeEssai()) t.push('<span class="alerte">Mode essai : données gardées seulement sur cet appareil</span>');
    else t.push(S.etat.role === "saisie" ? "Accès : saisie" : S.etat.role === "lecture" ? "Accès : lecture seule" : "Accès : aucune clé");
    var coupe = !navigator.onLine || S.etat.horsLigne;
    if (!S.modeEssai() && (!S.etat.aJour || coupe)) t.push('<span class="alerte">' + (coupe ? "Hors connexion" : "Classeur pas relu") + " : chiffres " + (S.etat.derniereSynchro ? "du " + dateHeure(S.etat.derniereSynchro) : "jamais relus") + ", peut-être pas à jour</span>");
    if (S.etat.enAttente) t.push('<span class="alerte">' + S.etat.enAttente + " saisie(s) gardée(s) sur l'appareil, envoi " + (coupe ? "au retour du réseau" : "à refaire") + "</span>");
    if (S.etat.erreur) t.push('<span class="alerte">' + esc(S.etat.erreur) + "</span>");
    document.getElementById("bandeau").innerHTML = t.join(" ");
    var titre = window.CONFIG.nomAppli || "Comptabilité Église";
    document.getElementById("titre").textContent = titre; document.title = titre; afficherLogo();
  }

  function aller(ecran) {
    if (!VUES[ecran]) ecran = "accueil";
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
    var titreSoldes = S.modeEssai() ? "Soldes (mode essai, cet appareil)" : (S.etat.aJour && navigator.onLine ? "Soldes à jour" : "Soldes au dernier relevé" + (S.etat.derniereSynchro ? " du " + dateHeure(S.etat.derniereSynchro) : "") + " : pas à jour");
    var h = '<section class="carte"><h2>' + titreSoldes + '</h2><div class="chiffres">' +
      chiffre("Caisse", s["571"]) + chiffre("Banque", s["5211"]) + chiffre("Épargne", s["521E"]) + (compteAPart().actif ? chiffre(compteAPart().nom, s["5381"]) : "") +
      chiffre("Dû à la CNPS", -(s["431"] || 0)) + chiffre("ITS dû aux impôts", -(s["447"] || 0)) + "</div></section>";
    var an = mois.slice(0, 4), cumul = cumulAnnee(S.etat.ecritures, an), p0 = parametres();
    h += '<section class="carte"><h2>Mois en cours (' + mois + ") et cumul de l'année " + an + "</h2>" +
      tableRecap([[mois, r], ["Cumul de l'année " + an, cumul]], { sansTotal: true, cumul: true }) +
      '<p class="petit">Le cumul additionne les douze mois de ' + an + " : c'est la ligne Total de l'écran « États annuels » pour " + an + "." +
      (Number(an) < Number(p0.annee) ? " L'exercice " + esc(p0.annee) + " n'a pas encore commencé : ce cumul porte sur " + an + "." : "") + "</p></section>";
    if (!operations("ouverture").length) h += '<section class="carte"><div class="message info">Pour commencer : écran « Paramètres » (taux de la quote-part, soutiens, salariés), puis écran « Ouverture » (soldes de caisse, de banque et d\'épargne au 31 décembre).</div></section>';
    if (S.modeEssai()) h += '<section class="carte"><div class="message info">Mode essai. Pour brancher le classeur Google de votre église, ouvrez l\'écran « Accès ».</div></section>';
    if (!S.modeEssai()) h += '<section class="carte"><button class="secondaire" id="synchro">Envoyer les saisies en attente et relire le classeur</button><div id="msgSynchro"></div></section>';
    contenu.innerHTML = h;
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
      '<div class="ligne"><div><label>Nom du compte à part</label><input id="o_apart" autocomplete="off" placeholder="Ex. : Microfinance" value="' + esc(p.compteAPartNom) + '"></div></div>';
    h += '<h3>Soutiens de fin de mois</h3><p class="petit">Une ligne par personne : nom, fonction et montant habituel. Retirer une personne ne change rien aux soutiens déjà enregistrés.</p>' +
      '<div class="liste-lignes"><div class="entetes-liste"><span>Nom</span><span>Fonction</span><span>Montant (F)</span><span></span></div><div id="o_soutiens"></div></div><button class="secondaire" id="o_sout_plus" type="button">+ Ajouter une ligne</button>';
    h += '<h3>Salariés de l\'église</h3><p class="petit">Une ligne par salarié, pasteur ou autre : nom, fonction (par exemple pasteur principal, gardien, secrétaire) et salaire brut mensuel.</p>' +
      '<div class="liste-lignes"><div class="entetes-liste"><span>Nom</span><span>Fonction</span><span>Salaire brut (F)</span><span></span></div><div id="o_pasteurs"></div></div><button class="secondaire" id="o_past_plus" type="button">+ Ajouter une ligne</button>';
    h += '<h3>Taux CNPS (à confirmer auprès de la CNPS)</h3><div class="ligne">' +
      champTaux("o_rs", "Retraite, part du salarié (%)", p.cnpsRetraiteSalarie) + champTaux("o_re", "Retraite, part de l'église (%)", p.cnpsRetraiteEmployeur) +
      champTaux("o_pf", "Prestations familiales (%)", p.cnpsPrestationsFamiliales) + champTaux("o_mat", "Maternité (%)", p.cnpsMaternite) +
      champTaux("o_at", "Accidents du travail (%)", p.cnpsAccidentTravail) + "</div>";
    if (peutSaisir()) h += '<button class="principal" id="o_param">Enregistrer les paramètres</button>';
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
    function lignePasteur(x) {
      return '<div class="ligne-personne"><input class="lp_nom" aria-label="Nom" placeholder="Nom" value="' + esc(x[0] || "") + '">' +
        '<input class="lp_fct" aria-label="Fonction" placeholder="Fonction (facultatif)" value="' + esc(x[2] || "") + '">' +
        '<input class="lp_mt" aria-label="Salaire brut" placeholder="Salaire brut (F)" inputmode="numeric" data-montant value="' + esc(x[1] || "") + '">' +
        '<button class="retirer" type="button" title="Retirer cette ligne" aria-label="Retirer cette ligne">✕</button></div>';
    }
    function remplir(id, lignes, fabrique, vide) {
      var z = document.getElementById(id);
      z.innerHTML = (lignes.length ? lignes : [vide]).map(fabrique).join("");
    }
    remplir("o_soutiens", lignesListe(p.soutiens), ligneSoutien, ["", "EPOUSES", ""]);
    remplir("o_pasteurs", lignesListe(p.pasteurs), lignePasteur, ["", "", ""]);
    contenu.addEventListener("click", function (ev) {
      var b = ev.target;
      if (!b.classList || !b.classList.contains("retirer")) return;
      var l = b.closest(".ligne-personne"), z = l.parentNode;
      l.parentNode.removeChild(l);
      if (!z.querySelector(".ligne-personne")) z.insertAdjacentHTML("beforeend", z.id === "o_soutiens" ? ligneSoutien(["", "EPOUSES", ""]) : lignePasteur(["", "", ""]));
    });
    document.getElementById("o_sout_plus").onclick = function () { document.getElementById("o_soutiens").insertAdjacentHTML("beforeend", ligneSoutien(["", "EPOUSES", ""])); var i = document.querySelectorAll("#o_soutiens .ls_nom"); i[i.length - 1].focus(); };
    document.getElementById("o_past_plus").onclick = function () { document.getElementById("o_pasteurs").insertAdjacentHTML("beforeend", lignePasteur(["", "", ""])); var i = document.querySelectorAll("#o_pasteurs .lp_nom"); i[i.length - 1].focus(); };
    function nettoyer(t) { return String(t || "").replace(/[;\n\r]/g, " ").replace(/\s+/g, " ").trim(); }
    function montantDe(t) { return String(t || "").replace(/[\s\u00a0\u202f.]/g, ""); }
    function lireListes() {
      var err = "", sout = [], past = [];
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
      });
      return { err: err, soutiens: sout.join("\n"), pasteurs: past.join("\n") };
    }
    var bp = document.getElementById("o_param");
    if (bp) bp.onclick = function () {
      var listes = lireListes();
      if (listes.err) { message("msgParam", listes.err, "erreur"); return; }
      var d = {
        nomEglise: val("o_nom"), annee: num("o_annee"), quotePartTaux: Number(val("o_taux")) / 100, quotePartArrondi: num("o_arr"), compteAPartNom: val("o_apart").trim(),
        soutiens: listes.soutiens, pasteurs: listes.pasteurs,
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
      if (ap.actif && !dejaPart && peutSaisir()) h += '<h3>Solde de départ « ' + esc(ap.nom) + ' »</h3><div class="ligne"><div><label>Date</label><input id="o_date_part" type="date" value="' + esc(ouv[ouv.length - 1].date) + '"></div><div><label>' + esc(ap.nom) + ' au 31 décembre (F)</label><input id="o_part" inputmode="numeric" data-montant></div></div><button class="principal" id="o_part_ok">Enregistrer ce solde de départ</button>';
    } else {
      h += '<div class="ligne"><div><label>Date d\'ouverture</label><input id="o_date" type="date" value="' + p.annee + '-01-01"></div>' +
        '<div><label>Caisse au 31 décembre (F)</label><input id="o_caisse" inputmode="numeric" data-montant></div>' +
        '<div><label>Banque au 31 décembre (F)</label><input id="o_banque" inputmode="numeric" data-montant></div>' +
        '<div><label>Épargne au 31 décembre (F)</label><input id="o_epargne" inputmode="numeric" data-montant></div>' +
        (ap.actif ? '<div><label>' + esc(ap.nom) + ' au 31 décembre (F)</label><input id="o_part" inputmode="numeric" data-montant></div>' : "") + '</div>';
      if (peutSaisir()) h += '<button class="principal" id="o_ouvrir">Enregistrer les soldes de départ</button>';
    }
    h += '<div id="msgOuv"></div></section>';
    contenu.innerHTML = h;
    var bpart = document.getElementById("o_part_ok");
    if (bpart) bpart.onclick = function () {
      var mt = num("o_part"), date = val("o_date_part");
      if (!mt) { message("msgOuv", "Indiquez le solde de départ.", "erreur"); return; }
      enregistrer("ouverture_part", date, { apart: mt }, nommerPart(C.ecrituresOuverture(date, 0, 0, 0, mt)), "msgOuv", vueOuverture);
    };
    var bo = document.getElementById("o_ouvrir");
    if (bo) bo.onclick = function () {
      var date = val("o_date");
      var d = { caisse: num("o_caisse"), banque: num("o_banque"), epargne: num("o_epargne") };
      if (ap.actif) d.apart = num("o_part");
      enregistrer("ouverture", date, d, nommerPart(C.ecrituresOuverture(date, d.caisse, d.banque, d.epargne, d.apart)), "msgOuv", vueOuverture);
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
    var h = '<div class="billetage-grille" style="grid-template-rows:repeat(' + lignes.length + ',auto)">';
    h += lignes.map(function (l) {
      if (l.entete) return '<div class="cel entete">Coupure</div>';
      if (l.section) return '<div class="cel section">' + l.section + "</div>";
      if (l.total) return '<div class="cel total">Total</div>';
      return '<div class="cel">' + l.lib + "</div>";
    }).join("");
    ["offrande", "dime"].forEach(function (bloc) {
      h += lignes.map(function (l) {
        if (l.entete) return '<div class="cel entete n">' + (bloc === "dime" ? "Dîme" : "Offrande") + " (nombre)</div>";
        if (l.section) return '<div class="cel section"></div>';
        if (l.total) return '<div class="cel total n" id="' + prefixe + (bloc === "dime" ? "_td" : "_to") + '">0 F</div>';
        rang++;
        var v = detail && detail[bloc] && detail[bloc][l.cle] ? detail[bloc][l.cle] : "";
        return '<div class="cel n"><input inputmode="numeric" autocomplete="off" enterkeyhint="' + (rang === nbCases ? "done" : "next") + '" aria-label="' + (bloc === "dime" ? "Dîme" : "Offrande") + " : " + esc(l.lib) + '" data-bloc="' + bloc + '" data-cle="' + l.cle + '" class="' + prefixe + '" value="' + esc(v) + '"' + (lectureSeule ? " disabled" : "") + "></div>";
      }).join("");
    });
    return h + "</div>";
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
    h += '<label>Type de dépense</label><select id="d_mode"><option value="dimanche">Dépense du dimanche</option><option value="fonctionnement">Charge de fonctionnement (assurance, réparations…)</option><option value="fin_de_mois">Soutiens de fin de mois</option></select><div id="d_form"></div><div id="msgD"></div></section>';
    contenu.innerHTML = h + sectionDernieres("depense");
    document.getElementById("d_mode").onchange = formDepense;
    formDepense();
  }

  function optionsCategories(mode) {
    return P.depenses.filter(function (c) { return c.modes.indexOf(mode) >= 0 && !c.auto && !c.masque; }).map(function (c) { return '<option value="' + c.code + '">' + esc(c.libelle) + "</option>"; }).join("");
  }

  function formDepense() {
    var mode = val("d_mode"), f = document.getElementById("d_form");
    if (mode === "fin_de_mois") {
      var soutiens = lignesListe(parametres().soutiens);
      var h = '<div class="ligne"><div><label>Date du paiement</label><input id="d_date" type="date" value="' + aujourdhui() + '"></div><div><label>Payé par</label><select id="d_moyen">' + optionsPayePar() + '</select></div></div>';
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
        enregistrer("depense", date, { mode: "fin_de_mois", moyen: moyen, lignes: liste }, ecr, "msgD", vueDepenses);
      };
      return;
    }
    f.innerHTML = '<div class="ligne"><div><label>Date</label><input id="d_date" type="date" value="' + aujourdhui() + '"></div>' +
      '<div><label>Catégorie</label><select id="d_cat">' + optionsCategories(mode) + "</select></div>" +
      '<div id="d_extra" hidden></div>' +
      '<div><label>Bénéficiaire ou objet</label><input id="d_ben"></div>' +
      '<div><label>Montant (F)</label><input id="d_mt" inputmode="numeric" data-montant></div>' +
      '<div><label>Payé par</label><select id="d_moyen">' + optionsPayePar() + '</select></div>' +
      '<div><label>N° de pièce justificative</label><input id="d_piece"></div></div><button class="principal" id="d_ok">Enregistrer la dépense</button>';
    // Noms de départements déjà écrits, repris comme suggestions (évite deux orthographes).
    var departements = [];
    operations("depense").forEach(function (o) { var d = o.donnees || {}; if (d.departement && departements.indexOf(d.departement) < 0) departements.push(d.departement); });
    departements.sort();
    function extra() {
      var c = C.categorie(val("d_cat")) || {}, e = document.getElementById("d_extra"), lb = document.getElementById("d_ben").previousElementSibling;
      lb.textContent = c.departement ? "Objet (facultatif)" : "Bénéficiaire ou objet";
      if (c.departement) {
        e.hidden = false;
        e.innerHTML = '<label>Nom du département</label><input id="d_dep" list="d_dep_liste" autocomplete="off" placeholder="Ex. : Chorale"><datalist id="d_dep_liste">' +
          departements.map(function (n) { return '<option value="' + esc(n) + '">'; }).join("") + "</datalist>";
      } else if (c.precision) {
        e.hidden = false;
        e.innerHTML = '<label>Précisez la dépense (obligatoire)</label><input id="d_prec" placeholder="Ex. : achat de bâches">';
      } else { e.hidden = true; e.innerHTML = ""; }
    }
    document.getElementById("d_cat").onchange = extra; extra();
    document.getElementById("d_ok").onclick = function () {
      var c = C.categorie(val("d_cat")) || {};
      var d = { date: val("d_date"), mode: mode, categorie: val("d_cat"), beneficiaire: val("d_ben"), montant: num("d_mt"), moyen: val("d_moyen"), piece: val("d_piece") };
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
      enregistrer("depense", d.date, d, C.ecrituresDepense(d), "msgD", vueDepenses);
    };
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
    var h = '<section class="carte"><h2>Caisse et banque</h2><div class="chiffres">' + chiffre("Caisse", s["571"]) + chiffre("Banque", s["5211"]) + chiffre("Épargne", s["521E"]) + (ap.actif ? chiffre(ap.nom, s["5381"]) : "") + "</div>";
    function libMouv(k) { return C.MOUVEMENTS[k].libelle.replace("le compte à part", "« " + ap.nom + " »").replace("du compte à part", "de « " + ap.nom + " »"); }
    if (peutSaisir()) {
      h += '<div class="ligne"><div><label>Date</label><input id="m_date" type="date" value="' + aujourdhui() + '"></div>' +
        '<div><label>Mouvement</label><select id="m_nat">' + Object.keys(C.MOUVEMENTS).filter(function (k) { return ap.actif || !C.MOUVEMENTS[k].aPart; }).map(function (k) { return '<option value="' + k + '">' + esc(libMouv(k)) + "</option>"; }).join("") + "</select></div>" +
        '<div><label>Montant (F)</label><input id="m_mt" inputmode="numeric" data-montant></div><div><label>Note ou n° de bordereau</label><input id="m_note"></div></div>' +
        '<button class="principal" id="m_ok">Enregistrer le mouvement</button><div id="msgM"></div>';
    }
    h += '<p class="petit">Contrôle chaque mois : le solde Banque ci-dessus doit être égal au solde du relevé bancaire.' + (ap.actif ? " Le solde « " + esc(ap.nom) + " » doit être égal à celui du livret ou du relevé de ce compte." : "") + '</p></section>';
    contenu.innerHTML = h + sectionDernieres("mouvement");
    var b = document.getElementById("m_ok");
    if (b) b.onclick = function () {
      var m = { date: val("m_date"), nature: val("m_nat"), montant: num("m_mt"), note: val("m_note") };
      if (C.MOUVEMENTS[m.nature] && C.MOUVEMENTS[m.nature].aPart) m.libelle = libMouv(m.nature);
      if (!m.montant) { message("msgM", "Indiquez le montant.", "erreur"); return; }
      enregistrer("mouvement", m.date, m, C.ecrituresMouvement(m), "msgM", vueBanque);
    };
  }

  // ---------- Salaires ----------
  function vueSalaires() {
    var p = parametres(), pasteurs = lignesListe(p.pasteurs);
    var h = '<section class="carte"><h2>Salaires des salariés de l\'église</h2><div class="message info">L\'appli calcule et suit les montants dus à la CNPS et aux impôts ; les déclarations restent à faire par l\'église. Taux à confirmer auprès de la CNPS.</div>';
    if (peutSaisir()) {
      h += '<div class="ligne"><div><label>Salarié</label><select id="s_nom">' + pasteurs.map(function (x, i) { return '<option value="' + i + '">' + esc(x[0]) + (x[2] ? " (" + esc(x[2]) + ")" : "") + "</option>"; }).join("") + '</select></div>' +
        '<div><label>Mois</label><input id="s_mois" type="month" value="' + aujourdhui().slice(0, 7) + '"></div>' +
        '<div><label>Date du paiement</label><input id="s_date" type="date" value="' + aujourdhui() + '"></div>' +
        '<div><label>Payé par</label><select id="s_moyen"><option value="banque">Banque</option><option value="caisse">Caisse</option></select></div>' +
        '<div><label>Salaire brut (F)</label><input id="s_brut" inputmode="numeric" data-montant></div>' +
        '<div><label>ITS retenu (F, selon le bulletin)</label><input id="s_its" inputmode="numeric" data-montant value="0"></div></div><div id="s_calc"></div>' +
        '<button class="principal" id="s_ok">Enregistrer le salaire</button><div id="msgS"></div>';
      if (!pasteurs.length) h += '<div class="message info">Ajoutez la liste des salariés de l\'église dans l\'écran Paramètres.</div>';
    }
    contenu.innerHTML = h + "</section>" + sectionDernieres("salaire");
    if (!peutSaisir() || !pasteurs.length) return;
    // Mode de paiement retenu pour chaque salarié sur cet appareil (banque par défaut).
    var CLE_MOYEN = "compta_eglise_moyen_salaire_v1", moyens = {};
    try { moyens = JSON.parse(localStorage.getItem(CLE_MOYEN) || "{}") || {}; } catch (e) { moyens = {}; }
    function remplir() {
      var x = pasteurs[Number(val("s_nom"))];
      document.getElementById("s_brut").value = x[1] || ""; formaterCase(document.getElementById("s_brut"), false);
      document.getElementById("s_moyen").value = moyens[x[0]] === "caisse" ? "caisse" : "banque";
      calc();
    }
    function calc() {
      var c = C.calculSalaire(num("s_brut"), num("s_its"), p);
      document.getElementById("s_calc").innerHTML = '<table style="margin-top:12px"><tr><td>Net versé au salarié (' + (val("s_moyen") === "caisse" ? "caisse" : "banque") + ')</td><td class="n">' + fmt(c.net) + "</td></tr><tr><td>ITS dû aux impôts</td><td class=\"n\">" + fmt(c.its) + "</td></tr><tr><td>Part du salarié due à la CNPS (retraite + CMU)</td><td class=\"n\">" + fmt(c.cnpsSalarie) + "</td></tr><tr><td>Charges de l'église dues à la CNPS</td><td class=\"n\">" + fmt(c.chargesEglise) + '</td></tr><tr class="total"><td>Coût total pour l\'église</td><td class="n">' + fmt(c.brut + c.chargesEglise) + "</td></tr></table>";
    }
    document.getElementById("s_nom").onchange = remplir;
    document.getElementById("s_brut").oninput = calc;
    document.getElementById("s_its").oninput = calc;
    document.getElementById("s_moyen").onchange = calc;
    remplir();
    document.getElementById("s_ok").onclick = function () {
      var s = { date: val("s_date"), mois: val("s_mois"), pasteur: pasteurs[Number(val("s_nom"))][0], brut: num("s_brut"), its: num("s_its"), taux: p, moyen: val("s_moyen") === "caisse" ? "caisse" : "banque" };
      if (!s.brut) { message("msgS", "Indiquez le salaire brut.", "erreur"); return; }
      moyens[s.pasteur] = s.moyen;
      try { localStorage.setItem(CLE_MOYEN, JSON.stringify(moyens)); } catch (e) {}
      var d = { date: s.date, mois: s.mois, pasteur: s.pasteur, brut: s.brut, its: s.its, moyen: s.moyen };
      enregistrer("salaire", s.date, d, C.ecrituresSalaire(s), "msgS", vueSalaires);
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
    contenu.innerHTML = h;
    function lister() {
      var m = val("j_mois");
      var l = S.etat.ecritures.filter(function (e) { return e.date.slice(0, 7) === m; });
      var vus = {};
      var lg = S.logo(), p = parametres(), nbAnn = 0;
      var t = '<table class="journal"><thead><tr><th>Date</th><th>Libellé</th><th>Débit</th><th>Crédit</th><th class="n">Montant</th><th class="ecran-seul"></th></tr></thead><tbody>';
      l.forEach(function (e) {
        var bouton = "";
        if (peutSaisir() && e.type !== "annulation" && !annulee(e.ref) && !vus[e.ref]) { bouton = '<button class="danger" data-ref="' + esc(e.ref) + '">Annuler l\'opération</button>'; vus[e.ref] = true; }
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
          S.enregistrer(op, ecr).then(function () { bandeau(); lister(); message("msgJ", "Opération annulée par contre-passation.", "ok"); }).catch(function (err) { message("msgJ", err.message, "erreur"); });
        };
      });
      document.getElementById("j_print").onclick = function () { window.print(); };
      document.getElementById("j_csv").onclick = function () { telecharger("journal-" + m + ".csv", csvJournal(l), "text/csv"); };
      document.getElementById("j_sauv").onclick = function () { telecharger("sauvegarde-comptabilite-" + aujourdhui() + ".json", S.exporterSauvegarde(), "application/json"); };
    }
    document.getElementById("j_mois").onchange = lister;
    lister();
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
    var h = '<section class="carte"><h2>États annuels ' + an + " – " + esc(p.nomEglise) + '</h2><p class="petit">Présentation simplifiée à faire valider par un comptable avant tout dépôt.</p><div class="ligne ecran-seul"><div><label>Exercice</label><input id="e_an" type="number" value="' + an + '"></div></div><button class="secondaire ecran-seul" id="e_print">Imprimer les états</button></section>';
    h += '<section class="carte"><h2>Compte de résultat (ressources et emplois)</h2>' + tableComptes("Ressources", cr.ressources, cr.totalRessources) + tableComptes("Emplois", cr.emplois, cr.totalEmplois) +
      '<p><strong>' + (cr.resultat >= 0 ? "Excédent" : "Déficit") + " de l'exercice : " + fmt(Math.abs(cr.resultat)) + "</strong></p></section>";
    h += '<section class="carte"><h2>Bilan au 31/12/' + an + "</h2>" + tableComptes("Actif", bi.actif, bi.totalActif) + tableComptes("Fonds et dettes", bi.passif, bi.totalPassif) +
      (bi.equilibre ? '<p class="petit">Bilan équilibré.</p>' : '<div class="message erreur">Bilan déséquilibré : vérifiez les saisies.</div>') + "</section>";
    h += '<section class="carte"><h2>Tableau des flux de trésorerie</h2>' + tableComptes("Encaissements", fl.entrees, fl.totalEntrees) + tableComptes("Décaissements", fl.sorties, fl.totalSorties) +
      "<p>Variation de la trésorerie : <strong>" + fmt(fl.variation) + "</strong></p></section>";
    h += tableauSoutiens(an);
    var moisL = moisDeLAnnee(E, an);
    h += '<section class="carte"><h2>État des ressources et des dépenses, mois par mois</h2>' + tableRecap(moisL) + "</section>";
    contenu.innerHTML = h;
    document.getElementById("e_an").onchange = function () { anneeEtats = num("e_an"); vueEtats(); };
    document.getElementById("e_print").onclick = function () { window.print(); };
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
    h += '<label>Nom de l\'église (imprimé sur le procès-verbal, le registre et les états)</label><input id="r_nom" value="' + esc(cx.nom) + '" placeholder="Ex. : Église … de …">' +
      '<label>Adresse de l\'application web Google (finit par /exec)</label><input id="r_url" inputmode="url" autocomplete="off" value="' + esc(cx.url) + '" placeholder="https://script.google.com/macros/s/…/exec">' +
      '<label>Clé d\'accès (saisie ou lecture, donnée par le gestionnaire financier)</label><input id="r_cle" type="password" autocomplete="off" placeholder="' + (S.aUneCle() ? "Clé déjà enregistrée : laisser vide pour la garder" : "") + '">' +
      '<button class="principal" id="r_ok">Enregistrer sur cet appareil</button>' +
      (S.modeEssai() ? "" : '<button class="secondaire" id="r_essai">Débrancher le classeur et revenir au mode essai</button>') + '<div id="msgR"></div></section>';
    var nbEssais = S.essaisPresents();
    if (nbEssais) h += '<section class="carte"><div class="message info">Cet appareil garde encore ' + nbEssais + ' saisie(s) faites en mode essai. Elles ne sont jamais envoyées au classeur de l\'église et n\'apparaissent pas dans ses chiffres.</div><button class="secondaire" id="r_essais">Effacer les essais de cet appareil</button></section>';
    contenu.innerHTML = h;
    var apres = null;
    try { apres = sessionStorage.getItem("compta_eglise_msg_acces"); sessionStorage.removeItem("compta_eglise_msg_acces"); } catch (e) {}
    if (apres) message("msgR", S.modeEssai() ? apres : (S.etat.erreur ? "Classeur non joint : " + S.etat.erreur : S.etat.horsLigne ? apres + " Pas de connexion : la clé sera vérifiée au retour du réseau." : apres + (S.etat.role === "saisie" ? " Clé de saisie acceptée." : S.etat.role === "lecture" ? " Clé de lecture acceptée." : "")), S.etat.erreur ? "erreur" : "ok");
    function recharger(texte) { try { sessionStorage.setItem("compta_eglise_msg_acces", texte); } catch (e) {} location.hash = "#reglages"; location.reload(); }
    var be = document.getElementById("r_essais");
    if (be) be.onclick = function () { if (window.confirm("Effacer les saisies d'essai gardées sur cet appareil ? Le classeur de l'église n'est pas touché.")) { S.effacerEssais(); vueReglages(); message("msgR", "Essais effacés de cet appareil.", "ok"); } };
    var bq = document.getElementById("r_essai");
    if (bq) bq.onclick = function () {
      if (S.etat.enAttente && !window.confirm(S.etat.enAttente + " saisie(s) de ce classeur ne sont pas encore envoyées. Elles resteront gardées pour ce classeur et partiront quand vous le rebrancherez. Continuer ?")) return;
      S.enregistrerConnexion(val("r_nom"), "", ""); recharger("Classeur débranché : cet appareil est en mode essai.");
    };
    document.getElementById("r_ok").onclick = function () {
      var url = val("r_url").trim();
      if (url !== cx.url && S.etat.enAttente && !window.confirm(S.etat.enAttente + " saisie(s) du classeur actuel ne sont pas encore envoyées. Elles resteront gardées pour ce classeur-là et ne partiront jamais vers le nouveau. Continuer ?")) return;
      var err = S.enregistrerConnexion(val("r_nom"), url, val("r_cle"));
      if (err) { message("msgR", err, "erreur"); return; }
      recharger(url ? "Enregistré sur cet appareil." : "Nom enregistré. Mode essai : aucun classeur branché.");
    };
  }

  var VUES = { accueil: vueAccueil, ouverture: vueOuverture, parametres: vueParametres, billetage: vueBilletage, controle: vueControle, depenses: vueDepenses, banque: vueBanque, salaires: vueSalaires, dons: vueDons, journal: vueJournal, etats: vueEtats, reglages: vueReglages };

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
