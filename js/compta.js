/*
 * Moteur comptable de l'appli (partie double simplifiée).
 * Chaque écriture est une ligne : un compte débité, un compte crédité, un montant.
 * Aucune écriture n'est modifiée ni supprimée : une erreur se corrige par une
 * écriture d'annulation (contre-passation), comme en comptabilité.
 * Ce fichier fonctionne dans le navigateur et dans Node (pour les tests).
 */
(function (root) {
  var PLAN = (typeof module !== "undefined" && module.exports) ? require("./plan-comptes.js") : root.PLAN;

  function nouvelId(prefixe) {
    var r = Math.random().toString(36).slice(2, 8);
    return (prefixe || "E") + "-" + Date.now().toString(36) + "-" + r;
  }

  function entier(x) {
    var n = Number(x);
    return isFinite(n) ? Math.round(n) : 0;
  }

  // ---------- Billetage ----------

  // detail = { dime: { b10000: 12, p500: 3, ... }, offrande: { ... } }
  function totalBloc(bloc) {
    var total = 0;
    if (!bloc) return 0;
    PLAN.coupures.billets.forEach(function (v) { total += v * entier(bloc["b" + v]); });
    PLAN.coupures.pieces.forEach(function (v) { total += v * entier(bloc["p" + v]); });
    return total;
  }

  function totalBilletage(detail) {
    var dime = totalBloc(detail && detail.dime);
    var offrande = totalBloc(detail && detail.offrande);
    return { dime: dime, offrande: offrande, total: dime + offrande };
  }

  // Quote-part : taux × base, arrondie au multiple supérieur (100 F par défaut).
  function quotePart(base, taux, arrondi) {
    var t = (taux === undefined) ? PLAN.defauts.quotePartTaux : Number(taux);
    var a = (arrondi === undefined) ? PLAN.defauts.quotePartArrondi : Number(arrondi);
    var brut = base * t;
    if (!a || a <= 1) return Math.round(brut);
    return Math.ceil(Math.round(brut * 100) / 100 / a) * a;
  }

  // Écart par coupure entre le billetage enregistré et un recomptage.
  function controleBilletage(enregistre, recompte) {
    var ecarts = [];
    ["dime", "offrande"].forEach(function (bloc) {
      var a = (enregistre && enregistre[bloc]) || {};
      var b = (recompte && recompte[bloc]) || {};
      PLAN.coupures.billets.map(function (v) { return "b" + v; })
        .concat(PLAN.coupures.pieces.map(function (v) { return "p" + v; }))
        .forEach(function (cle) {
          var d = entier(b[cle]) - entier(a[cle]);
          if (d !== 0) ecarts.push({ bloc: bloc, coupure: cle, enregistre: entier(a[cle]), recompte: entier(b[cle]), ecart: d });
        });
    });
    var ta = totalBilletage(enregistre), tb = totalBilletage(recompte);
    return { ecarts: ecarts, ecartMontant: tb.total - ta.total, conforme: ecarts.length === 0 };
  }

  // ---------- Générateurs d'écritures ----------

  function ligne(date, libelle, debit, credit, montant, ref, extra) {
    var l = { id: nouvelId("E"), date: date, libelle: libelle, debit: debit, credit: credit, montant: entier(montant), ref: ref || "" };
    if (extra) Object.keys(extra).forEach(function (k) { l[k] = extra[k]; });
    return l;
  }

  function ecrituresOuverture(date, soldeCaisse, soldeBanque, soldeEpargne, soldeAPart) {
    var l = [];
    if (entier(soldeCaisse) > 0) l.push(ligne(date, "Solde de caisse à l'ouverture", "571", "12", soldeCaisse, "OUVERTURE", { type: "ouverture" }));
    if (entier(soldeBanque) > 0) l.push(ligne(date, "Solde de banque à l'ouverture", "5211", "12", soldeBanque, "OUVERTURE", { type: "ouverture" }));
    if (entier(soldeEpargne) > 0) l.push(ligne(date, "Solde d'épargne à l'ouverture", "521E", "12", soldeEpargne, "OUVERTURE", { type: "ouverture" }));
    if (entier(soldeAPart) > 0) l.push(ligne(date, "Solde du compte à part à l'ouverture", "5381", "12", soldeAPart, "OUVERTURE", { type: "ouverture" }));
    return l;
  }

  // b = { id, date, type: "dimanche"|"soir", detail, comptePar, taux, arrondi }
  function ecrituresBilletage(b) {
    var t = totalBilletage(b.detail);
    var l = [];
    var ref = b.id;
    if (b.type === "soir") {
      if (t.total > 0) l.push(ligne(b.date, "Offrandes du culte en semaine", "571", "70443", t.total, ref, { type: "billetage" }));
      return l;
    }
    if (t.dime > 0) l.push(ligne(b.date, "Dîmes du dimanche", "571", "70442", t.dime, ref, { type: "billetage" }));
    if (t.offrande > 0) l.push(ligne(b.date, "Offrandes du dimanche", "571", "70441", t.offrande, ref, { type: "billetage" }));
    var qp = quotePart(t.total, b.taux, b.arrondi);
    if (qp > 0) l.push(ligne(b.date, "Quote-part bureau national (" + Math.round((b.taux === undefined ? PLAN.defauts.quotePartTaux : b.taux) * 100) + " %)", "6521", "571", qp, ref, { type: "quote_part" }));
    return l;
  }

  function categorie(code) {
    for (var i = 0; i < PLAN.depenses.length; i++) if (PLAN.depenses[i].code === code) return PLAN.depenses[i];
    return null;
  }

  // d = { id, date, mode, categorie, beneficiaire, montant, moyen: "caisse"|"banque", piece }
  function ecrituresDepense(d) {
    var c = categorie(d.categorie);
    if (!c) throw new Error("Catégorie inconnue : " + d.categorie);
    var tresor = TRESOR_MOYEN[d.moyen] || "571";
    var lib;
    if (c.precision) {
      var prec = String(d.precision || "").trim() || String(d.beneficiaire || "").trim();
      if (!prec) throw new Error("Précisez la dépense « Autre ».");
      lib = (c.libelleJournal || c.libelle) + " : " + prec + (d.beneficiaire && String(d.beneficiaire).trim() !== prec ? " – " + d.beneficiaire : "");
    } else lib = c.libelle + (d.beneficiaire ? " – " + d.beneficiaire : "");
    // Période payée (assurances) : seulement dans le libellé, jamais dans le montant.
    if (c.periode && d.assurNom) lib += " – " + d.assurNom;
    if (c.periode && d.periode) {
      var deb = String(d.periodeDebut || "");
      lib += " – paiement " + String(d.periode).toLowerCase() + (/^\d{4}-\d{2}-\d{2}$/.test(deb) ? " à partir du " + deb.slice(8, 10) + "/" + deb.slice(5, 7) + "/" + deb.slice(0, 4) : "");
    }
    return [ligne(d.date, lib, c.compte, tresor, d.montant, d.id, { type: "depense", mode: d.mode, categorie: c.code, piece: d.piece || "", beneficiaire: d.beneficiaire || "" })];
  }

  // Compte de trésorerie selon « Payé par ».
  var TRESOR_MOYEN = { caisse: "571", banque: "5211", apart: "5381" };

  var MOUVEMENTS = {
    versement_banque: { libelle: "Versement des espèces à la banque", debit: "5211", credit: "571" },
    retrait_banque:   { libelle: "Retrait à la banque pour la caisse", debit: "571", credit: "5211" },
    frais_bancaires:  { libelle: "Frais bancaires", debit: "631", credit: "5211" },
    vers_epargne:     { libelle: "Virement vers le compte d'épargne", debit: "521E", credit: "5211" },
    depuis_epargne:   { libelle: "Virement depuis le compte d'épargne", debit: "5211", credit: "521E" },
    paiement_cnps:    { libelle: "Paiement des cotisations CNPS", debit: "431", credit: "5211" },
    paiement_its:     { libelle: "Paiement de l'impôt retenu sur salaires (ITS)", debit: "447", credit: "5211" },
    reste_salaire_caisse: { libelle: "Paiement d'un reste de salaire dû, par la caisse", debit: "422", credit: "571" },
    reste_salaire_banque: { libelle: "Paiement d'un reste de salaire dû, par la banque", debit: "422", credit: "5211" },
    vers_compte_part:   { libelle: "Mise de côté : de la caisse vers le compte à part", debit: "5381", credit: "571", aPart: true },
    depuis_compte_part: { libelle: "Retour du compte à part vers la caisse", debit: "571", credit: "5381", aPart: true }
  };

  function ecrituresMouvement(m) {
    var def = MOUVEMENTS[m.nature];
    if (!def) throw new Error("Mouvement inconnu : " + m.nature);
    return [ligne(m.date, (m.libelle || def.libelle) + (m.note ? " – " + m.note : ""), def.debit, def.credit, m.montant, m.id, { type: "mouvement", nature: m.nature, piece: m.piece || "" })];
  }

  // don = { id, date, donateur, origine, conditions, forme: "argent"|"nature", moyen, montant, immobilisation, description }
  function ecrituresDon(don) {
    if (don.forme === "nature") {
      var immo = null;
      PLAN.immobilisations.forEach(function (i) { if (i.code === don.immobilisation) immo = i; });
      if (!immo) throw new Error("Type de bien inconnu : " + don.immobilisation);
      return [ligne(don.date, "Don ou legs en nature : " + (don.description || immo.libelle) + " – " + (don.donateur || ""), immo.compte, "167", don.montant, don.id, { type: "don" })];
    }
    var tresor = don.moyen === "banque" ? "5211" : "571";
    return [ligne(don.date, "Don en argent – " + (don.donateur || ""), tresor, "70410", don.montant, don.id, { type: "don" })];
  }

  // Calcul d'un salaire. its = montant de l'impôt retenu, saisi depuis le bulletin.
  // sansRetenues : salarié non soumis aux retenues (pas encore déclaré) : ni ITS, ni CNPS, ni charges
  // de l'église ; le coût est le salaire versé. Les cotisations restent peut-être dues : rien n'est calculé.
  function calculSalaire(brut, its, taux, sansRetenues) {
    var t = taux || PLAN.defauts;
    var b = entier(brut);
    if (sansRetenues) return { brut: b, its: 0, cnpsSalarie: 0, net: b, chargesEglise: 0, sansRetenues: true, detail: {} };
    var basePlafond = Math.min(b, t.cnpsRetraitePlafond);
    var basePetite = Math.min(b, t.cnpsPlafondPetit);
    var retraiteSal = Math.round(basePlafond * t.cnpsRetraiteSalarie);
    var retraiteEmp = Math.round(basePlafond * t.cnpsRetraiteEmployeur);
    var pf = Math.round(basePetite * t.cnpsPrestationsFamiliales);
    var mat = Math.round(basePetite * t.cnpsMaternite);
    var at = Math.round(basePetite * t.cnpsAccidentTravail);
    var retenuesSal = retraiteSal + t.cmuSalarie;
    var chargesEmp = retraiteEmp + pf + mat + at + t.cmuEmployeur;
    var impot = entier(its);
    return {
      brut: b, its: impot, cnpsSalarie: retenuesSal, net: b - impot - retenuesSal,
      chargesEglise: chargesEmp, detail: { retraiteSal: retraiteSal, cmuSal: t.cmuSalarie, retraiteEmp: retraiteEmp, prestationsFamiliales: pf, maternite: mat, accidentTravail: at, cmuEmp: t.cmuEmployeur }
    };
  }

  // s = { id, date, pasteur, brut, its, taux, moyen: "banque" (par défaut) | "caisse" }
  function ecrituresSalaire(s) {
    var c = calculSalaire(s.brut, s.its, s.taux, s.sansRetenues);
    var lib = " – " + (s.pasteur || "") + " (" + (s.mois || s.date.slice(0, 7)) + ")" + (s.sansRetenues ? ", retenues non calculées" : "");
    var l = [];
    var caisse = s.moyen === "caisse";
    var treso = caisse ? "571" : "5211", qui = caisse ? "caisse" : "banque";
    // remis : ce qui est réellement donné au salarié (par défaut, le net). La caisse ou la banque baisse de ce
    // montant ; l'ITS et les cotisations restent dus en entier. Moins que le net : le reste est dû au salarié (422).
    // Plus que le net : le surplus est une charge de l'église (6618, à confirmer : charge ou avance à récupérer).
    var remis = s.remis === undefined || s.remis === null || s.remis === "" ? c.net : entier(s.remis);
    var paye = Math.min(remis, c.net);
    if (paye > 0) l.push(ligne(s.date, "Salaire net payé par la " + qui + lib, "6611", treso, paye, s.id, { type: "salaire" }));
    if (remis < c.net) l.push(ligne(s.date, "Reste du salaire net, dû au salarié" + lib, "6611", "422", c.net - remis, s.id, { type: "salaire" }));
    if (remis > c.net) l.push(ligne(s.date, "Versé au-delà du net par la " + qui + " (charge de l'église, à confirmer)" + lib, "6618", treso, remis - c.net, s.id, { type: "salaire" }));
    if (c.its > 0) l.push(ligne(s.date, "ITS retenu, dû aux impôts" + lib, "6611", "447", c.its, s.id, { type: "salaire" }));
    if (c.cnpsSalarie > 0) l.push(ligne(s.date, "Part salariale CNPS et CMU, due" + lib, "6611", "431", c.cnpsSalarie, s.id, { type: "salaire" }));
    if (c.chargesEglise > 0) l.push(ligne(s.date, "Charges sociales de l'église, dues à la CNPS" + lib, "664", "431", c.chargesEglise, s.id, { type: "salaire" }));
    return l;
  }

  // Annulation : contre-passe toutes les écritures d'une opération.
  function ecrituresAnnulation(ecritures, ref, date, motif) {
    return ecritures.filter(function (e) { return e.ref === ref && e.type !== "annulation"; }).map(function (e) {
      return ligne(date, "Annulation : " + e.libelle + (motif ? " (" + motif + ")" : ""), e.credit, e.debit, e.montant, ref, { type: "annulation", annule: e.id, mode: e.mode || "", categorie: e.categorie || "" });
    });
  }

  // Soldes du compte à part (5381) par poche. La poche de chaque écriture est notée dans
  // donnees.poches de son opération ({ id d'écriture: nom de poche }) ; sans note : poche "" (sans poche).
  // Les opérations annulées sont écartées en entier : la somme des poches égale toujours le solde du compte.
  function soldesPoches(ecritures, operations) {
    var poche = {}, annulees = {}, r = {};
    (operations || []).forEach(function (o) { var p = o && o.donnees && o.donnees.poches; if (p) Object.keys(p).forEach(function (id) { poche[id] = p[id]; }); });
    ecritures.forEach(function (e) { if (e.type === "annulation") annulees[e.ref] = true; });
    ecritures.forEach(function (e) {
      if (e.type === "annulation" || annulees[e.ref]) return;
      var sens = e.debit === "5381" ? 1 : e.credit === "5381" ? -1 : 0;
      if (!sens) return;
      var p = poche[e.id] || "";
      r[p] = (r[p] || 0) + sens * e.montant;
    });
    return r;
  }

  function operationAnnulee(ecritures, ref) {
    return ecritures.some(function (e) { return e.ref === ref && e.type === "annulation"; });
  }

  // ---------- Soldes et états ----------

  function classe(compte) { return String(compte).charAt(0); }

  function soldes(ecritures, jusquA) {
    var s = {};
    ecritures.forEach(function (e) {
      if (jusquA && e.date > jusquA) return;
      s[e.debit] = (s[e.debit] || 0) + e.montant;
      s[e.credit] = (s[e.credit] || 0) - e.montant;
    });
    return s; // positif = solde débiteur
  }

  // Écriture libre (saisie par un comptable) : plusieurs lignes, chacune un compte avec un montant au
  // débit ou au crédit ; total des débits = total des crédits. Le moteur ne connaît que des écritures
  // « un débit, un crédit » : l'écriture est découpée en paires équilibrées, toutes avec le même libellé
  // et la même référence (l'annulation les contre-passe ensemble).
  // d = { id, date, libelle, piece, lignes: [{ compte, debit, credit }] }
  function ecrituresLibre(d) {
    var lib = String(d.libelle || "").trim(), deb = [], cre = [], sd = 0, sc = 0, vus = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.date || ""))) throw new Error("Indiquez la date de l'écriture.");
    if (!lib) throw new Error("Indiquez le libellé de l'écriture.");
    (d.lignes || []).forEach(function (l, i) {
      var c = String(l.compte || "").trim(), dv = entier(l.debit), cv = entier(l.credit);
      if (!c && !dv && !cv) return;
      if (!c) throw new Error("Ligne " + (i + 1) + " : choisissez un compte.");
      if (dv < 0 || cv < 0) throw new Error("Ligne " + (i + 1) + " : un montant ne peut pas être négatif.");
      if ((dv > 0) === (cv > 0)) throw new Error("Ligne " + (i + 1) + " : mettez un montant au débit ou au crédit, pas les deux, et pas zéro.");
      vus[c] = (vus[c] || "") + (dv ? "D" : "C");
      if (dv) { deb.push([c, dv]); sd += dv; } else { cre.push([c, cv]); sc += cv; }
    });
    if (!deb.length || !cre.length) throw new Error("Il faut au moins une ligne au débit et une ligne au crédit.");
    Object.keys(vus).forEach(function (c) { if (/D/.test(vus[c]) && /C/.test(vus[c])) throw new Error("Le compte " + c + " est à la fois au débit et au crédit : ce n'est pas une écriture."); });
    function f(x) { return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
    if (sd !== sc) throw new Error("Écriture déséquilibrée : débits " + f(sd) + " F, crédits " + f(sc) + " F (écart " + f(Math.abs(sd - sc)) + " F). Rien n'est enregistré.");
    var r = [], a = 0, b = 0;
    deb = deb.map(function (x) { return x.slice(); }); cre = cre.map(function (x) { return x.slice(); });
    while (a < deb.length && b < cre.length) {
      var m = Math.min(deb[a][1], cre[b][1]);
      r.push(ligne(d.date, lib, deb[a][0], cre[b][0], m, d.id, { type: "libre", piece: d.piece || "" }));
      deb[a][1] -= m; cre[b][1] -= m;
      if (!deb[a][1]) a++;
      if (!cre[b][1]) b++;
    }
    return r;
  }

  // Balance générale (AUDCIF, art. 19) : pour chaque compte, solde à l'ouverture de l'exercice,
  // cumul des mouvements débiteurs et créditeurs de la période, solde à la date de fin.
  // Ouverture = écritures d'avant le début + écritures de type « ouverture ». Les charges et produits
  // (classes 6 et 7) des exercices précédents arrivent soldés dans le compte 13 (résultat non affecté).
  function balance(ecritures, debut, fin) {
    var acc = {};
    function a(c) { return acc[c] = acc[c] || { compte: c, ouv: 0, mD: 0, mC: 0 }; }
    ecritures.forEach(function (e) {
      if (fin && e.date > fin) return;
      var m = e.montant, avant = debut && e.date < debut;
      if (avant || e.type === "ouverture") {
        [[e.debit, m], [e.credit, -m]].forEach(function (x) {
          var c = x[0], k = classe(c);
          if (avant && (k === "6" || k === "7")) c = "13";
          a(c).ouv += x[1];
        });
      } else { a(e.debit).mD += m; a(e.credit).mC += m; }
    });
    var t = { ouvD: 0, ouvC: 0, mD: 0, mC: 0, finD: 0, finC: 0 };
    var lignes = Object.keys(acc).sort().map(function (c) {
      var x = acc[c], f = x.ouv + x.mD - x.mC;
      var l = { compte: c, libelle: libelleCompte(c), ouvD: Math.max(x.ouv, 0), ouvC: Math.max(-x.ouv, 0), mD: x.mD, mC: x.mC, finD: Math.max(f, 0), finC: Math.max(-f, 0) };
      Object.keys(t).forEach(function (k) { t[k] += l[k]; });
      return l;
    }).filter(function (l) { return l.ouvD || l.ouvC || l.mD || l.mC; });
    return { lignes: lignes, totaux: t, equilibree: t.ouvD === t.ouvC && t.mD === t.mC && t.finD === t.finC };
  }

  // Grand-livre (AUDCIF, art. 19) : les mouvements de la période, compte par compte, avec le solde
  // à l'ouverture (même règle que la balance) et le solde progressif.
  function grandLivre(ecritures, debut, fin) {
    var b = balance(ecritures, debut, fin), par = {};
    b.lignes.forEach(function (l) { par[l.compte] = { compte: l.compte, libelle: l.libelle, ouverture: l.ouvD - l.ouvC, lignes: [], totalDebit: 0, totalCredit: 0, solde: l.finD - l.finC }; });
    ecritures.slice().sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; }).forEach(function (e) {
      if ((fin && e.date > fin) || (debut && e.date < debut) || e.type === "ouverture") return;
      [[e.debit, e.credit, e.montant, 0], [e.credit, e.debit, 0, e.montant]].forEach(function (x) {
        var g = par[x[0]]; if (!g) return;
        g.lignes.push({ date: e.date, libelle: e.libelle, piece: e.piece || "", contrepartie: x[1], debit: x[2], credit: x[3], ref: e.ref, type: e.type });
        g.totalDebit += x[2]; g.totalCredit += x[3];
      });
    });
    return Object.keys(par).sort().map(function (c) {
      var g = par[c], s = g.ouverture;
      g.lignes.forEach(function (l) { s += l.debit - l.credit; l.solde = s; });
      return g;
    });
  }

  function libelleCompte(c) { return (PLAN.comptes[c] && PLAN.comptes[c].libelle) || ("Compte " + c); }

  function compteDeResultat(ecritures, debut, fin) {
    var dans = ecritures.filter(function (e) { return (!debut || e.date >= debut) && (!fin || e.date <= fin); });
    var s = soldes(dans);
    var ressources = [], emplois = [], totR = 0, totE = 0;
    Object.keys(s).sort().forEach(function (c) {
      if (classe(c) === "7" && s[c] !== 0) { ressources.push({ compte: c, libelle: libelleCompte(c), montant: -s[c] }); totR += -s[c]; }
      if (classe(c) === "6" && s[c] !== 0) { emplois.push({ compte: c, libelle: libelleCompte(c), montant: s[c] }); totE += s[c]; }
    });
    return { ressources: ressources, emplois: emplois, totalRessources: totR, totalEmplois: totE, resultat: totR - totE };
  }

  function bilan(ecritures, fin) {
    var s = soldes(ecritures, fin);
    var actif = [], passif = [], totA = 0, totP = 0;
    var resultat = 0;
    Object.keys(s).sort().forEach(function (c) {
      var k = classe(c), v = s[c];
      if (v === 0 || k === "9") return;
      if (k === "6" || k === "7") { resultat -= v; return; }
      if (v > 0 && (k === "2" || k === "4" || k === "5")) { actif.push({ compte: c, libelle: libelleCompte(c), montant: v }); totA += v; }
      else { passif.push({ compte: c, libelle: libelleCompte(c), montant: -v }); totP += -v; }
    });
    passif.push({ compte: "13", libelle: resultat >= 0 ? "Excédent de l'exercice" : "Déficit de l'exercice", montant: resultat });
    totP += resultat;
    return { actif: actif, passif: passif, totalActif: totA, totalPassif: totP, equilibre: totA === totP };
  }

  var TRESO = { "571": 1, "5211": 1, "521E": 1, "5381": 1 };

  // Flux de trésorerie : entrées et sorties de caisse et banque, hors virements internes.
  function fluxTresorerie(ecritures, debut, fin) {
    var entrees = {}, sorties = {}, totE = 0, totS = 0;
    ecritures.forEach(function (e) {
      if ((debut && e.date < debut) || (fin && e.date > fin)) return;
      if (e.type === "ouverture") return;
      var d = TRESO[e.debit], c = TRESO[e.credit];
      if (d && c) return; // virement interne
      if (d) { entrees[e.credit] = (entrees[e.credit] || 0) + e.montant; totE += e.montant; }
      if (c) { sorties[e.debit] = (sorties[e.debit] || 0) + e.montant; totS += e.montant; }
    });
    function liste(o) { return Object.keys(o).sort().map(function (k) { return { compte: k, libelle: libelleCompte(k), montant: o[k] }; }); }
    return { entrees: liste(entrees), sorties: liste(sorties), totalEntrees: totE, totalSorties: totS, variation: totE - totS };
  }

  // Récapitulatif mensuel comme dans l'Excel 2026.
  function recapMensuel(ecritures, mois) {
    var r = { dimes: 0, offrandesDimanche: 0, offrandesSemaine: 0, dons: 0, depensesDimanche: 0, depensesAutres: 0, quotePart: 0, salaires: 0 };
    ecritures.forEach(function (e) {
      if (e.date.slice(0, 7) !== mois) return;
      var sens = e.type === "annulation" ? -1 : 1;
      var compteProduit = e.type === "annulation" ? e.debit : e.credit;
      var compteCharge = e.type === "annulation" ? e.credit : e.debit;
      if (compteProduit === "70442") r.dimes += sens * e.montant;
      if (compteProduit === "70441") r.offrandesDimanche += sens * e.montant;
      if (compteProduit === "70443") r.offrandesSemaine += sens * e.montant;
      if (compteProduit === "70410") r.dons += sens * e.montant;
      if (classe(compteCharge) === "6") {
        if (compteCharge === "6521") r.quotePart += sens * e.montant;
        else if (compteCharge === "6611" || compteCharge === "664") r.salaires += sens * e.montant;
        else if (e.mode === "dimanche") r.depensesDimanche += sens * e.montant;
        else r.depensesAutres += sens * e.montant;
      }
    });
    r.totalRecettes = r.dimes + r.offrandesDimanche + r.offrandesSemaine + r.dons;
    r.totalDepenses = r.quotePart + r.depensesDimanche + r.depensesAutres + r.salaires;
    r.net = r.totalRecettes - r.totalDepenses;
    return r;
  }

  function verifierEquilibre(ecritures) {
    var s = soldes(ecritures), total = 0;
    Object.keys(s).forEach(function (k) { total += s[k]; });
    return total === 0;
  }

  var API = {
    nouvelId: nouvelId, totalBloc: totalBloc, totalBilletage: totalBilletage, quotePart: quotePart,
    controleBilletage: controleBilletage, ecrituresOuverture: ecrituresOuverture, ecrituresBilletage: ecrituresBilletage,
    ecrituresDepense: ecrituresDepense, ecrituresMouvement: ecrituresMouvement, ecrituresDon: ecrituresDon,
    calculSalaire: calculSalaire, ecrituresSalaire: ecrituresSalaire, ecrituresAnnulation: ecrituresAnnulation,
    operationAnnulee: operationAnnulee, soldes: soldes, compteDeResultat: compteDeResultat, bilan: bilan, balance: balance, grandLivre: grandLivre, ecrituresLibre: ecrituresLibre,
    fluxTresorerie: fluxTresorerie, recapMensuel: recapMensuel, verifierEquilibre: verifierEquilibre,
    libelleCompte: libelleCompte, MOUVEMENTS: MOUVEMENTS, soldesPoches: soldesPoches, categorie: categorie
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.COMPTA = API;
})(this);
