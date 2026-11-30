/* =========================================================
   Calculateur de rentabilité — interface de la page /rentabilite.
   Les calculs sont dans rentabilite-calc.js (window.IERenta).
   Les saisies restent dans le navigateur (localStorage) : rien n'est envoyé.
   Tout texte venant d'une saisie ou d'un lien partagé est écrit avec
   textContent ou value, jamais en HTML.
   ========================================================= */
(function () {
  "use strict";
  var R = window.IERenta;
  if (!R) return;

  var doc = document;
  var cfg = window.IE_CONFIG || {};
  var reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var STORE = "ie-rentabilite-v1";
  var NB = " ";

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return [].slice.call((ctx || doc).querySelectorAll(sel)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function assign(a) {
    for (var i = 1; i < arguments.length; i++) {
      var b = arguments[i];
      for (var k in b) if (Object.prototype.hasOwnProperty.call(b, k)) a[k] = b[k];
    }
    return a;
  }

  /* ---------- Données ---------- */
  /* ZERO donne la liste des champs et leur type. */
  var ZERO = {
    nom: "", surface: 0, prixAffiche: 0, prixNegocie: 0, agence: 0, notairePct: 0, travaux: 0, travauxLignes: [], meubles: 0,
    apport: 0, fraisBanque: 0, duree: 0, taux: 0, assurance: 0,
    mode: "longue", meuble: true, lots: [],
    nuit: 0, occupation: 0, sejour: 0, menageFacture: 0, menageCout: 0, commission: 0, conciergerie: 0, autresLoyers: 0, classe: false,
    taxeFonciere: 0, copro: 0, pno: 0, provision: 0, gestion: 0, gli: 0, comptable: 0, cfe: 0, abonnements: 0, autresCharges: 0,
    regime: "aucun", tmi: 0, terrainPct: 0, dureeBati: 0, dureeTravaux: 0, dureeMeubles: 0,
    prixM2Revente: 0, cible: 0, horizon: 0
  };
  var ENUMS = { mode: ["longue", "courte"], regime: ["aucun", "microFoncier", "reelFoncier", "microBic", "reelBic", "is"] };
  var REGLAGES = {
    notairePct: 8, duree: 25, taux: 3.6, assurance: 0.3,
    occupation: 60, sejour: 3, commission: 15, provision: 10,
    tmi: 30, terrainPct: 15, dureeBati: 30, dureeTravaux: 10, dureeMeubles: 7, horizon: 10
  };
  /* Exemple fictif affiché à la première visite. */
  var EXEMPLE = {
    surface: 35, prixAffiche: 92000, prixNegocie: 82000, travaux: 15000, meubles: 3500,
    apport: 8000, fraisBanque: 1200, lots: [{ nom: "Appartement", loyer: 690 }],
    taxeFonciere: 750, copro: 480, pno: 140
  };
  /* Référence des liens partagés (version 1) : un lien ne transporte que ce qui en diffère.
     FIGÉE : pour changer les réglages par défaut, modifier REGLAGES et créer une version 2 ici. */
  var BASE_LIEN = {
    1: assign(clone(ZERO), {
      notairePct: 8, duree: 25, taux: 3.6, assurance: 0.3, occupation: 60, sejour: 3, commission: 15, provision: 10,
      tmi: 30, terrainPct: 15, dureeBati: 30, dureeTravaux: 10, dureeMeubles: 7, horizon: 10
    })
  };
  var VERSION_LIEN = 1;
  function vide() { return assign(clone(ZERO), REGLAGES, { lots: [{ nom: "", loyer: 0 }] }); }
  function exemple() { return assign(vide(), clone(EXEMPLE)); }

  function liste(v, champ) {
    if (!Array.isArray(v)) return [];
    return v.slice(0, 30).map(function (x) {
      var o = { nom: x && typeof x.nom === "string" ? x.nom.slice(0, 40) : "" };
      var n = Number(x && x[champ]);
      o[champ] = isFinite(n) ? Math.max(0, Math.min(1e9, n)) : 0;
      return o;
    });
  }
  /* Ne garde que les champs connus, au bon type : une sauvegarde ou un lien abîmé ne casse rien. */
  function nettoyer(src, base) {
    var out = base;
    if (src && typeof src === "object") {
      Object.keys(ZERO).forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(src, k)) return;
        var v = src[k], z = ZERO[k];
        if (k === "lots") out[k] = liste(v, "loyer");
        else if (k === "travauxLignes") out[k] = liste(v, "montant");
        else if (ENUMS[k]) { if (ENUMS[k].indexOf(v) >= 0) out[k] = v; }
        else if (typeof z === "boolean") out[k] = !!v;
        else if (typeof z === "string") out[k] = typeof v === "string" ? v.slice(0, 60) : "";
        else { var n = Number(v); if (isFinite(n)) out[k] = Math.max(-1e9, Math.min(1e9, n)); }
      });
    }
    if (!out.lots.length) out.lots = [{ nom: "", loyer: 0 }];
    return out;
  }

  function lireSauvegarde() { try { var brut = window.localStorage.getItem(STORE); return brut ? JSON.parse(brut) : null; } catch (e) { return null; } }
  function enregistrer() { try { window.localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} }

  /* Lien partagé : seules les valeurs qui diffèrent de la référence voyagent, en base64 dans le fragment de l'adresse. */
  function encoder(st) {
    var o = { v: VERSION_LIEN }, ref = BASE_LIEN[VERSION_LIEN];
    Object.keys(ZERO).forEach(function (k) { if (JSON.stringify(st[k]) !== JSON.stringify(ref[k])) o[k] = st[k]; });
    var octets = new TextEncoder().encode(JSON.stringify(o)), bin = "";
    for (var i = 0; i < octets.length; i++) bin += String.fromCharCode(octets[i]);
    return window.btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decoder(str) {
    if (!str || typeof str !== "string" || str.length > 8000) return null;
    try {
      var b = str.replace(/-/g, "+").replace(/_/g, "/");
      while (b.length % 4) b += "=";
      var bin = window.atob(b), octets = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) octets[i] = bin.charCodeAt(i);
      var o = JSON.parse(new TextDecoder().decode(octets));
      return o && typeof o === "object" && !Array.isArray(o) && BASE_LIEN[o.v] ? o : null;
    } catch (e) { return null; }
  }

  var partage = decoder(window.__IE_CALC);
  var sauvegarde = partage ? null : lireSauvegarde();
  var state = partage ? nettoyer(partage, clone(BASE_LIEN[partage.v])) : sauvegarde ? nettoyer(sauvegarde, vide()) : exemple();

  /* ---------- Formats ---------- */
  var nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
  /* Arrondi symétrique : −25,5 € et 25,5 € doivent donner le même chiffre partout sur la page. */
  function arr(x) { return x < 0 ? -Math.round(-x) : Math.round(x); }
  function entier(x) { return nf0.format(Math.abs(arr(x))); }
  function eur(x) { return (arr(x) < 0 ? "−" : "") + entier(x) + NB + "€"; }
  function signe(x) { var r = arr(x); return (r > 0 ? "+" : r < 0 ? "−" : "") + entier(r) + NB + "€"; }
  function pct(x, d) {
    d = d == null ? 1 : d;
    var v = Math.round(x * 100 * Math.pow(10, d)) / Math.pow(10, d);
    return (v < 0 ? "−" : "") + Math.abs(v).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }) + NB + "%";
  }
  function nombre(x, d) { var p = Math.pow(10, d || 0); return (Math.round(x * p) / p).toLocaleString("fr-FR"); }
  function ans(n) { return nombre(n) + (n > 1 ? " ans" : " an"); }
  /* Cashflow mensuel affiché = somme des lignes arrondies, pour que l'addition tombe juste à l'écran. */
  function cashAffiche(x, impotAn) { return arr(x.revenus / 12) - arr(x.charges / 12) - arr(x.creditAn / 12) - arr((impotAn || 0) / 12); }
  function addition(parts) {
    return parts.filter(function (p) { return arr(p[0]) > 0; }).map(function (p) { return eur(p[0]) + " " + p[1]; }).join(" + ");
  }

  function lire(v) {
    var t = String(v).replace(/[\s  ]/g, "").replace(/−/g, "-").replace(",", ".").replace(/[^0-9.\-]/g, "");
    var n = parseFloat(t);
    return isFinite(n) ? n : 0;
  }
  function affichage(v, f) { return f === "eur" ? (arr(v) < 0 ? "-" : "") + entier(v) : String(Math.round(v * 100) / 100).replace(".", ","); }
  function brut(v, f) { return String(f === "eur" ? Math.round(v) : Math.round(v * 100) / 100).replace(".", ","); }

  /* ---------- Champs ---------- */
  var champs = $$("[data-k]").map(function (el) {
    return { el: el, k: el.getAttribute("data-k"), f: el.getAttribute("data-f") || "", bool: el.hasAttribute("data-bool"), zero: el.hasAttribute("data-zero") };
  });
  function champ(k) { for (var i = 0; i < champs.length; i++) if (champs[i].k === k) return champs[i]; return null; }

  function ecrireChamp(c, force) {
    var el = c.el, v = state[c.k];
    if (el.type === "radio") el.checked = (c.bool ? (v ? "1" : "0") : String(v)) === el.value;
    else if (el.type === "checkbox") el.checked = !!v;
    else if (el.tagName === "SELECT" || el.type === "range") el.value = String(v);
    else if (c.f === "txt") { if (force || doc.activeElement !== el) el.value = v || ""; }
    else if (force || doc.activeElement !== el || el.readOnly) el.value = v ? affichage(v, c.f) : (c.zero ? "0" : "");
  }
  function synchroniser(k, force) { champs.forEach(function (c) { if (!k || c.k === k) ecrireChamp(c, force); }); }

  champs.forEach(function (c) {
    var el = c.el;
    if (el.type === "radio") {
      el.addEventListener("change", function () { if (el.checked) { state[c.k] = c.bool ? el.value === "1" : el.value; change(); } });
    } else if (el.type === "checkbox") {
      el.addEventListener("change", function () { state[c.k] = el.checked; change(); });
    } else if (el.tagName === "SELECT" || el.type === "range") {
      var maj = function () { state[c.k] = lire(el.value); change(); };
      el.addEventListener("input", maj); el.addEventListener("change", maj);
    } else if (c.f === "txt") {
      el.addEventListener("input", function () { state[c.k] = el.value.slice(0, 60); change(); });
    } else {
      el.addEventListener("input", function () { if (!el.readOnly) { state[c.k] = lire(el.value); change(); } });
      el.addEventListener("focus", function () {
        if (el.readOnly) return;
        var v = state[c.k];
        el.value = v ? brut(v, c.f) : "";
        window.setTimeout(function () { try { if (doc.activeElement === el) el.select(); } catch (e) {} }, 0);
      });
      el.addEventListener("blur", function () { ecrireChamp(c); });
    }
  });

  /* Lignes ajoutables : lots (loyer) et postes de travaux (montant). */
  var LISTES = {
    lots: { champ: "loyer", unite: "€/mois", nom: "Lot", vide: true },
    travauxLignes: { champ: "montant", unite: "€", nom: "Poste", vide: false }
  };
  function el(tag, cls) { var n = doc.createElement(tag); if (cls) n.className = cls; return n; }
  function dessiner(cle) {
    var def = LISTES[cle], boite = $("#rc-" + cle);
    if (!boite) return;
    boite.textContent = "";
    state[cle].forEach(function (item, i) {
      var ligne = el("div", "rc-line");
      var nom = el("input");
      nom.type = "text"; nom.maxLength = 40; nom.autocomplete = "off";
      nom.placeholder = def.nom + " " + (i + 1);
      nom.setAttribute("aria-label", "Nom, " + def.nom.toLowerCase() + " " + (i + 1));
      nom.value = item.nom || "";
      nom.addEventListener("input", function () { item.nom = nom.value.slice(0, 40); change(); });

      var boiteVal = el("div", "rc-input"), val = el("input"), unite = el("span", "rc-unit");
      val.type = "text"; val.inputMode = "numeric"; val.autocomplete = "off"; val.placeholder = "0";
      val.setAttribute("aria-label", (cle === "lots" ? "Loyer mensuel, lot " : "Montant, poste ") + (i + 1));
      val.value = item[def.champ] ? affichage(item[def.champ], "eur") : "";
      unite.textContent = def.unite;
      val.addEventListener("input", function () { item[def.champ] = Math.max(0, lire(val.value)); change(); });
      val.addEventListener("focus", function () {
        val.value = item[def.champ] ? brut(item[def.champ], "eur") : "";
        window.setTimeout(function () { try { if (doc.activeElement === val) val.select(); } catch (e) {} }, 0);
      });
      val.addEventListener("blur", function () { val.value = item[def.champ] ? affichage(item[def.champ], "eur") : ""; });
      boiteVal.appendChild(val); boiteVal.appendChild(unite);

      var suppr = el("button", "rc-del");
      suppr.type = "button";
      suppr.setAttribute("aria-label", "Supprimer, " + def.nom.toLowerCase() + " " + (i + 1));
      suppr.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      suppr.addEventListener("click", function () {
        var pos = state[cle].indexOf(item);
        if (pos >= 0) state[cle].splice(pos, 1);
        if (def.vide && !state[cle].length) state[cle].push({ nom: "", loyer: 0 });
        dessiner(cle); change();
      });

      ligne.appendChild(nom); ligne.appendChild(boiteVal); ligne.appendChild(suppr);
      boite.appendChild(ligne);
    });
  }
  $$("[data-add]").forEach(function (b) {
    b.addEventListener("click", function () {
      var cle = b.getAttribute("data-add"), def = LISTES[cle];
      if (!def || state[cle].length >= 30) return;
      var item = { nom: "" }; item[def.champ] = 0;
      state[cle].push(item);
      dessiner(cle); change();
      var champsNom = $$("#rc-" + cle + " .rc-line > input");
      if (champsNom.length) champsNom[champsNom.length - 1].focus();
    });
  });
  $$("[data-set]").forEach(function (b) {
    b.addEventListener("click", function () {
      var k = b.getAttribute("data-set");
      state[k] = Number(b.getAttribute("data-val"));
      synchroniser(k); change();
    });
  });

  /* ---------- Sorties ---------- */
  var sorties = {};
  $$("[data-out]").forEach(function (n) { var k = n.getAttribute("data-out"); (sorties[k] = sorties[k] || []).push(n); });
  function out(k, texte, negatif) {
    var l = sorties[k];
    if (!l) return;
    for (var i = 0; i < l.length; i++) {
      if (l[i].textContent !== texte) l[i].textContent = texte;
      if (negatif != null) l[i].classList.toggle("is-neg", !!negatif);
    }
  }
  function montrer(cle, oui) { $$('[data-show="' + cle + '"]').forEach(function (n) { n.hidden = !oui; }); }

  var cashEl = $("#rc-cash"), cashVal = 0, cashAnim = 0, cashSecours = 0;
  function afficherCash(valeur, pret) {
    var cible = pret ? valeur : 0;
    function poser(x) { cashEl.textContent = signe(x); cashEl.classList.toggle("is-neg", arr(x) < 0); }
    cashEl.classList.toggle("is-idle", !pret);
    window.cancelAnimationFrame(cashAnim);
    window.clearTimeout(cashSecours);
    if (reduced || doc.hidden || Math.abs(cible - cashVal) < 1) { cashVal = cible; poser(cible); return; }
    cashSecours = window.setTimeout(function () { window.cancelAnimationFrame(cashAnim); cashVal = cible; poser(cible); }, 700);
    var de = cashVal, t0 = window.performance.now();
    function pas(t) {
      var p = Math.min(1, (t - t0) / 380), e = 1 - Math.pow(1 - p, 3);
      cashVal = de + (cible - de) * e;
      poser(p < 1 ? cashVal : cible);
      if (p < 1) cashAnim = window.requestAnimationFrame(pas); else cashVal = cible;
    }
    cashAnim = window.requestAnimationFrame(pas);
  }

  var PONT = { microFoncier: "microBic", microBic: "microFoncier", reelFoncier: "reelBic", reelBic: "reelFoncier" };
  var travauxAuto = false;
  function normaliser() {
    var total = 0;
    state.travauxLignes.forEach(function (l) { total += Math.max(0, l.montant || 0); });
    var auto = total > 0, c = champ("travaux");
    if (auto) state.travaux = total;
    if (c && (auto || auto !== travauxAuto)) { c.el.readOnly = auto; ecrireChamp(c); }
    travauxAuto = auto;
    if (R.regimesDisponibles(state).indexOf(state.regime) < 0) {
      state.regime = PONT[state.regime] || "aucun";
      synchroniser("regime");
    }
  }

  var cibleTrouvee = null;
  var boiteStress = $("#rc-stress"), jauge = $("#rc-meter"), curseur = $("#rc-horizon"), tableau = $("#rc-compare");
  var taxes = {};
  $$("[data-tax]").forEach(function (n) { taxes[n.getAttribute("data-tax")] = n; });

  function rendre() {
    var s = state, r = R.compute(s);
    var apres = r.regime !== "aucun";
    var pret = r.prix > 0 && r.revenus > 0;
    var courte = r.mode === "courte";
    var cash = cashAffiche(r, r.impot);
    var tmiTxt = nombre(s.tmi) + NB + "%";

    $$("[data-mode]").forEach(function (n) { n.hidden = n.getAttribute("data-mode") !== r.mode; });
    $$(".rc-regime").forEach(function (n) {
      var k = n.getAttribute("data-regime");
      n.hidden = r.regimes.indexOf(k) < 0;
      n.classList.toggle("is-on", k === r.regime);
    });
    $$("[data-set]").forEach(function (b) { b.classList.toggle("is-on", Number(b.getAttribute("data-val")) === s[b.getAttribute("data-set")]); });
    montrer("impot", apres);
    montrer("cotisations", r.cotisationsCourte);

    /* 1. Le bien */
    out("hintNego", !s.prixNegocie ? "Le prix que tu penses obtenir. Vide, le calcul prend le prix affiché."
      : !s.prixAffiche ? "Le prix que tu penses obtenir."
      : r.remise > 0.0005 ? "Soit " + pct(r.remise) + " sous le prix affiché."
      : r.remise < -0.0005 ? "Soit " + pct(-r.remise) + " au-dessus du prix affiché."
      : "Au prix affiché, sans négociation.");
    out("hintSurface", r.prixM2 ? "Soit " + eur(r.prixM2) + " le m²." : "La surface habitable de l'annonce.");
    out("hintNotaire", r.notaire ? "Soit " + eur(r.notaire) + "." : "Environ 8" + NB + "% du prix dans l'ancien.");
    out("hintTravaux", travauxAuto ? "Total des postes détaillés juste en dessous." : "Demande des devis. Sans devis, garde une marge de sécurité.");
    out("coutBien", eur(r.coutBien));
    out("fCoutBien", addition([[r.prix, "de prix"], [r.agence, "d'agence"], [r.notaire, "de notaire"], [r.travaux, "de travaux"], [r.meubles, "de meubles"]]));

    /* 2. Le financement */
    out("emprunt", eur(r.emprunt));
    out("mensualite", eur(r.mensualite));
    out("mensualiteLong", eur(r.mensualite) + " par mois");
    out("coutCredit", eur(r.coutCredit));
    out("fCredit", r.emprunt > 0 && r.duree > 0
      ? eur(r.interetsTotal) + " d'intérêts + " + eur(r.assuranceAn * r.duree) + " d'assurance sur " + ans(r.duree) + ". Chaque mois\u00A0: " + eur(r.mensualiteCredit) + " de crédit + " + eur(r.mensualiteAssurance) + " d'assurance."
      : r.emprunt > 0 ? "Renseigne la durée du crédit." : "Pas de crédit\u00A0: tout est payé avec ton apport.");

    /* 3. Les loyers */
    var nuits = 365 / 12 * Math.min(100, Math.max(0, s.occupation)) / 100;
    out("hintOccupation", "Soit environ " + nombre(nuits) + " nuits louées par mois.");
    out("hintSejour", "Soit environ " + nombre(nuits / Math.max(1, s.sejour || 1)) + " ménages par mois.");
    out("revenusMois", eur(r.revenus / 12) + " par mois");
    out("fRevenus", !(r.revenus > 0) ? "" : courte
      ? addition([[r.rev.nuitsAn / 12, "de nuitées"], [r.rev.menageFactureAn / 12, "de ménage facturé"], [r.rev.longTermeAn / 12, "d'autres loyers"]]) + ". Soit " + eur(r.revenus) + " par an."
      : "Soit " + eur(r.revenus) + " par an" + (s.lots.length > 1 ? ", pour " + s.lots.length + " lots." : "."));

    /* 4. Les charges */
    out("chargesAn", eur(r.charges) + " par an");
    out("fCharges", r.lignesCharges.length
      ? r.lignesCharges.map(function (l) { return l.libelle + " " + eur(l.montant); }).join(" · ") + ". Soit " + eur(r.charges / 12) + " par mois."
      : "Aucune charge saisie.");

    /* 5. Les impôts */
    Object.keys(taxes).forEach(function (k) {
      var t = r.impots[k], n = taxes[k];
      var texte = t.possible
        ? "Impôt estimé\u00A0: " + eur(t.impot) + " par an\nCashflow\u00A0: " + signe(cashAffiche(r, t.impot)) + " par mois"
        : "Pas possible ici\u00A0: plus de " + eur(t.plafond) + " de loyers par an.";
      if (n.textContent !== texte) n.textContent = texte;
      n.classList.toggle("is-off", !t.possible);
    });
    var abatt = pct(r.impots.microBic.abattement, 0);
    out("texteMicroBic", (courte && !s.classe ? "Meublé de tourisme non classé. " : "Location meublée. ") + abatt + " de tes loyers sont retirés d'office, tu es imposé sur le reste.");
    out("fAmort", "Amortissement retenu\u00A0: " + eur(r.amort.total) + " par an, dont " + eur(r.amort.bati) + " pour le bâti, " + eur(r.amort.travaux) + " pour les travaux et " + eur(r.amort.meubles) + " pour les meubles.");
    var t = r.impots[r.regime], credit = eur(r.interetsAn1 + r.assuranceAn) + " d'intérêts et d'assurance";
    var fImpot = "Choisis un régime ci-dessus pour estimer l'impôt.";
    if (r.regime === "microFoncier" || r.regime === "microBic") {
      fImpot = eur(r.revenus) + " de loyers − " + pct(t.abattement, 0) + " = " + eur(t.base) + " imposables, taxés à " + tmiTxt + " + " + (r.regime === "microBic" ? "18,6" : "17,2") + NB + "% de prélèvements sociaux.";
    } else if (r.regime === "reelFoncier") {
      fImpot = eur(r.revenus) + " de loyers − " + eur(r.charges) + " de charges − " + credit + " = " + eur(t.base) + (t.base > 0 ? " imposables, taxés à " + tmiTxt + " + 17,2" + NB + "% de prélèvements sociaux." : ". Résultat négatif\u00A0: pas d'impôt cette année.");
    } else if (r.regime === "reelBic") {
      fImpot = eur(r.revenus) + " de loyers − " + eur(r.charges) + " de charges − " + credit + " − " + eur(t.amortUtilise) + " d'amortissement = " + eur(t.base) + (t.base > 0 ? " imposables, taxés à " + tmiTxt + " + 18,6" + NB + "% de prélèvements sociaux." : ". Rien à imposer cette année.");
    } else if (r.regime === "is") {
      fImpot = eur(r.revenus) + " de loyers − " + eur(r.charges) + " de charges − " + credit + " − " + eur(r.amort.total) + " d'amortissement = " + eur(t.base) + (t.base > 0 ? " de bénéfice, taxé à 15" + NB + "% jusqu'à 42" + NB + "500" + NB + "€." : ". Pas de bénéfice\u00A0: pas d'impôt cette année.");
    }
    out("impotAn", apres ? eur(r.impot) + " par an" : "Non compté");
    out("fImpot", fImpot);

    /* 6. La valeur après travaux */
    var aValeur = r.revente.valeur > 0;
    out("revientM2", s.surface > 0 ? eur(r.revientM2) + " le m²" : "—");
    out("valeur", aValeur ? eur(r.revente.valeur) : "—");
    out("marge", aValeur ? signe(r.revente.marge) : "—", aValeur && r.revente.marge < 0);
    out("fMarge", aValeur
      ? "Soit " + (r.revente.margePct > 0 ? "+" : "") + pct(r.revente.margePct) + " par rapport à ton coût total de " + eur(r.coutTotal) + ". Avant frais de vente et impôt sur la plus-value."
      : s.surface > 0 ? "Renseigne le prix du marché au m² pour voir l'écart." : "Renseigne la surface à l'étape 1, puis le prix du marché au m².");

    /* Carte de résultat */
    var suffixe = apres ? " après impôt." : ", avant impôt.";
    out("titre", s.nom ? s.nom : "Ton résultat");
    out("tagImpot", apres ? "après impôt" : "avant impôt");
    afficherCash(cash, pret);
    out("verdict", !(r.prix > 0) ? "Entre le prix du bien à l'étape 1 pour lancer le calcul."
      : !(r.revenus > 0) ? "Entre les loyers à l'étape 3 pour voir le résultat."
      : arr(cash) > 0 ? "Sur le papier, ce bien se paie tout seul et laisse " + eur(cash) + " par mois" + suffixe
      : arr(cash) === 0 ? "Sur le papier, les loyers couvrent tout juste le crédit et les charges" + suffixe
      : "Sur le papier, il manque " + eur(-cash) + " par mois" + suffixe + " C'est ce que tu sors de ta poche.");
    out("brute", pret ? pct(r.rentaBrute) : "—");
    out("nette", pret ? pct(r.rentaNette) : "—");
    out("mRevenus", signe(r.revenus / 12));
    out("mCharges", signe(-r.charges / 12));
    out("mCredit", signe(-r.creditAn / 12));
    out("mImpot", signe(-r.impot / 12));
    out("mCash", pret ? signe(cash) : "—", pret && arr(cash) < 0);
    out("barCash", pret ? signe(cash) : "—", pret && arr(cash) < 0);

    /* Six chiffres expliqués */
    out("coutTotal", eur(r.coutTotal));
    out("fCoutTotal", eur(r.coutBien) + " pour le bien" + (r.fraisBanque > 0 ? " + " + eur(r.fraisBanque) + " de frais de banque" : "") + ". Financé par " + eur(r.emprunt) + " de crédit et " + eur(r.apport) + " d'apport.");
    out("fBrute", pret ? eur(r.revenus) + " de revenus par an ÷ " + eur(r.coutTotal) + " = " + pct(r.rentaBrute) : "Revenus d'une année ÷ coût total du projet");
    out("fNette", pret ? "(" + eur(r.revenus) + " − " + eur(r.charges) + " de charges) ÷ " + eur(r.coutTotal) + " = " + pct(r.rentaNette) + (apres ? ". Après impôt\u00A0: " + pct(r.rentaNetteNette) + "." : "") : "(Revenus − charges) ÷ coût total du projet");
    out("fCash", pret ? eur(r.revenus / 12) + " de revenus − " + eur(r.charges / 12) + " de charges − " + eur(r.creditAn / 12) + " de crédit" + (apres ? " − " + eur(r.impot / 12) + " d'impôt" : "") + " = " + signe(cash) + " par mois" : "Revenus − charges − crédit − impôt");
    var levier = pret && r.apport > 0 && r.cash > 0;
    out("rendementApport", levier ? pct(r.rendementApport) : "—");
    out("fApport", levier ? eur(r.cash) + " de cashflow par an ÷ " + eur(r.apport) + " d'apport = " + pct(r.rendementApport)
      : !pret ? "Cashflow d'une année ÷ apport"
      : !(r.apport > 0) ? "Sans apport, ce ratio ne se calcule pas\u00A0: la banque finance tout."
      : "Le cashflow est négatif\u00A0: pour l'instant, ton apport ne rapporte rien chaque mois.");

    /* Le prix à viser */
    var bouton = $('[data-action="appliquer"]');
    cibleTrouvee = null;
    if (!pret) {
      out("cible", "—"); out("cibleTexte", "Remplis d'abord le prix du bien et les loyers.");
    } else {
      var pc = R.prixCible(s, s.cible);
      if (pc.impossible) {
        out("cible", "—");
        out("cibleTexte", "Même en payant le bien 0 €, ce cashflow n'est pas atteint avec ces loyers, ces travaux et ces charges. Revois-les, ou allonge le crédit.");
      } else if (pc.plafond) {
        out("cible", "—");
        out("cibleTexte", "Avec ces chiffres, l'objectif est atteint quel que soit le prix. Vérifie tes loyers et tes charges.");
      } else {
        out("cible", eur(pc.prix));
        var ref = s.prixAffiche > 0 ? s.prixAffiche : r.prix;
        if (pc.prix >= r.prix && pc.prix - r.prix < 100) {
          out("cibleTexte", "Ton prix de " + eur(r.prix) + " est pile au maximum\u00A0: l'objectif est atteint, sans marge.");
        } else if (pc.prix >= r.prix) {
          out("cibleTexte", "Ton prix de " + eur(r.prix) + " est déjà en dessous\u00A0: l'objectif est atteint, avec " + eur(pc.prix - r.prix) + " de marge.");
        } else {
          cibleTrouvee = pc.prix;
          out("cibleTexte", "Soit " + pct(1 - pc.prix / ref) + " sous le prix " + (s.prixAffiche > 0 ? "affiché" : "saisi") + ", et " + eur(r.prix - pc.prix) + " de moins que le prix retenu dans ton calcul.");
        }
      }
    }
    if (bouton) bouton.hidden = cibleTrouvee == null;

    /* Tests de résistance */
    if (boiteStress) {
      boiteStress.textContent = "";
      if (pret) R.stress(s).forEach(function (c) {
        var li = el("li"), nom = el("span", "rc-stress-label"), val = el("strong"), note = el("small");
        nom.textContent = c.libelle;
        var v = arr(c.cashMois);
        val.textContent = signe(v);
        val.classList.toggle("is-neg", v < 0);
        note.textContent = "Soit " + eur(cash - v) + " de moins chaque mois.";
        li.appendChild(nom); li.appendChild(val); li.appendChild(note);
        boiteStress.appendChild(li);
      });
      else { var vide1 = el("li"); vide1.textContent = "Remplis le prix du bien et les loyers pour lancer les tests."; boiteStress.appendChild(vide1); }
    }

    /* Dans le temps */
    var dureeMax = Math.max(1, Math.round(r.duree) || 1);
    var h = Math.max(1, Math.min(dureeMax, Math.round(s.horizon) || 1));
    if (curseur) { curseur.max = String(dureeMax); curseur.value = String(h); curseur.disabled = !(r.emprunt > 0 && r.duree > 0); }
    var ligneAn = r.echeancier[h - 1];
    var restant = ligneAn ? ligneAn.restant : 0, rembourse = r.emprunt - restant;
    out("tAn", "Après " + ans(h));
    out("tRembourse", eur(rembourse));
    out("tRestant", eur(restant));
    out("tCash", signe(r.cash * h), r.cash < 0);
    if (jauge) jauge.style.width = (r.emprunt > 0 ? Math.round(rembourse / r.emprunt * 100) : 0) + "%";
    out("tPart", r.emprunt > 0 ? pct(rembourse / r.emprunt, 0) + " du crédit remboursé." : "Pas de crédit à rembourser.");
    out("tRevente", aValeur
      ? "Si tu revendais alors au prix du marché de l'étape 6 (" + eur(r.revente.valeur) + "), il resterait " + eur(r.revente.valeur - restant) + " une fois le crédit soldé, avant frais de vente et impôt."
      : "Remplis l'étape 6 pour voir ce qu'il resterait en cas de revente.");

    /* Longue durée ou courte durée */
    var L = R.compute(s, { mode: "longue" }), C = R.compute(s, { mode: "courte" });
    var deux = r.prix > 0 && L.revenus > 0 && C.rev.courteAn > 0;
    if (tableau) tableau.hidden = !deux;
    out("compareTexte", deux
      ? "Même bien, même crédit, deux façons de louer. La colonne surlignée est celle de ton calcul."
      : "Remplis les deux onglets de l'étape 3, longue durée et courte durée\u00A0: les deux scénarios s'afficheront côte à côte.");
    if (deux) {
      [["L", L], ["C", C]].forEach(function (p) {
        var c = p[0], x = p[1];
        out("c" + c + "Revenus", eur(x.revenus));
        out("c" + c + "Charges", eur(x.charges));
        out("c" + c + "Brute", pct(x.rentaBrute));
        out("c" + c + "Nette", pct(x.rentaNette));
        out("c" + c + "Cash", signe(cashAffiche(x, 0)));
      });
      $$("td", tableau).forEach(function (td) {
        var k = td.getAttribute("data-out") || "";
        td.classList.toggle("is-on", k.charAt(1) === (courte ? "C" : "L"));
      });
    }

    /* Bandeau du haut */
    var estExemple = memeCalcul(s, exemple());
    out("notice", estExemple
      ? "Les chiffres déjà remplis sont un exemple fictif. Remplace-les par ceux de ton annonce."
      : "Tes chiffres sont enregistrés sur cet appareil\u00A0: tu les retrouves en revenant sur cette page.");
    var bEx = $('[data-action="exemple"]');
    if (bEx) bEx.hidden = estExemple;
  }

  function memeCalcul(a, b) {
    var x = clone(a), y = clone(b);
    ["horizon", "cible"].forEach(function (k) { delete x[k]; delete y[k]; });
    return JSON.stringify(x) === JSON.stringify(y);
  }

  /* ---------- Changements ---------- */
  var minuteur = 0, utilise = false;
  function suivi(meta, ga) {
    try {
      if (window.fbq) window.fbq("trackCustom", meta);
      if (window.gtag) window.gtag("event", ga);
    } catch (e) {}
  }
  function change() {
    normaliser();
    rendre();
    window.clearTimeout(minuteur);
    minuteur = window.setTimeout(enregistrer, 250);
    if (!utilise) { utilise = true; suivi("CalculateurUtilise", "calculateur_utilise"); }
  }
  function charger(nouveau) {
    state = nouveau;
    dessiner("lots"); dessiner("travauxLignes");
    normaliser(); synchroniser(null, true); rendre(); enregistrer();
  }

  /* ---------- Actions ---------- */
  var toastEl = $("#rc-toast"), toastT = 0;
  function toast(texte) {
    if (!toastEl) return;
    toastEl.textContent = texte;
    toastEl.classList.add("is-visible");
    window.clearTimeout(toastT);
    toastT = window.setTimeout(function () { toastEl.classList.remove("is-visible"); }, 3200);
  }
  function copieSecours(texte) {
    return new Promise(function (ok, ko) {
      var zone = doc.createElement("textarea");
      zone.value = texte; zone.setAttribute("readonly", "");
      zone.style.position = "fixed"; zone.style.opacity = "0";
      doc.body.appendChild(zone); zone.select();
      var fait = false;
      try { fait = doc.execCommand("copy"); } catch (e) {}
      doc.body.removeChild(zone);
      if (fait) ok(); else ko();
    });
  }
  function copier(texte) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(texte).catch(function () { return copieSecours(texte); });
    return copieSecours(texte);
  }
  var ACTIONS = {
    vider: function () {
      if (!memeCalcul(state, exemple()) && !window.confirm("Effacer tous les chiffres saisis ?")) return;
      charger(vide());
      var premier = champ("prixAffiche");
      if (premier) premier.el.focus();
    },
    exemple: function () {
      if (!window.confirm("Remplacer tes chiffres par ceux de l'exemple ?")) return;
      charger(exemple());
    },
    partager: function () {
      var lien = window.location.origin + window.location.pathname + "#c=" + encoder(state);
      copier(lien).then(function () { toast("Lien copié. Ouvre-le sur n'importe quel appareil pour retrouver ce calcul."); },
        function () { window.prompt("Copie ce lien pour retrouver ton calcul :", lien); });
      suivi("CalculateurPartage", "calculateur_partage");
    },
    imprimer: function () { window.print(); },
    appliquer: function () {
      if (cibleTrouvee == null) return;
      var applique = cibleTrouvee;
      state.prixNegocie = applique;
      synchroniser("prixNegocie", true); change();
      toast("Prix négocié mis à jour\u00A0: " + eur(applique) + ".");
    }
  };
  $$("[data-action]").forEach(function (b) {
    b.addEventListener("click", function () { var f = ACTIONS[b.getAttribute("data-action")]; if (f) f(); });
  });
  var form = $("#rc-form");
  if (form) form.addEventListener("submit", function (e) { e.preventDefault(); });

  /* ---------- Démarrage ---------- */
  dessiner("lots"); dessiner("travauxLignes");
  normaliser(); synchroniser(); rendre();
  if (partage) { enregistrer(); toast("Calcul chargé depuis le lien."); }
  /* Un lien de calcul collé alors que la page est déjà ouverte : même traitement qu'au chargement. */
  window.addEventListener("hashchange", function () {
    var h = window.location.hash;
    if (h.indexOf("#c=") !== 0) return;
    var recu = decoder(h.slice(3));
    try { window.history.replaceState(null, "", window.location.pathname + window.location.search); } catch (e) {}
    if (!recu) return;
    charger(nettoyer(recu, clone(BASE_LIEN[recu.v])));
    toast("Calcul chargé depuis le lien.");
  });

  /* Liens de sortie : même suivi que sur la page de liens. */
  $$("[data-booking]").forEach(function (a) {
    if (cfg.bookingUrl) a.href = cfg.bookingUrl;
    a.addEventListener("click", function () { if (window.IETrack) window.IETrack.track("Lead", { content_name: "Appel découverte", source: "rentabilite" }); });
  });
  $$("[data-club]").forEach(function (a) {
    a.addEventListener("click", function () { if (window.IETrack) window.IETrack.track("ViewContent", { content_name: "Club IMMO Élite", source: "rentabilite" }); });
  });

  /* Barre de résultat sur mobile : visible tant qu'on remplit, masquée devant la carte de résultat. */
  var barre = $("#rc-bar"), carte = $("#resultat");
  if ("IntersectionObserver" in window) {
    if (barre && carte && form) {
      var voitCarte = false, voitForm = false;
      var veille = new IntersectionObserver(function (entrees) {
        entrees.forEach(function (e) { if (e.target === carte) voitCarte = e.isIntersecting; else voitForm = e.isIntersecting; });
        barre.classList.toggle("is-visible", voitForm && !voitCarte);
      });
      veille.observe(carte); veille.observe(form);
    }
    var apparition = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); apparition.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    $$(".reveal").forEach(function (n) { apparition.observe(n); });
  } else {
    $$(".reveal").forEach(function (n) { n.classList.add("is-in"); });
  }

  /* Inclinaison 3D des deux cartes de sortie, au pointeur précis uniquement. */
  if (!reduced && window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    $$(".tilt").forEach(function (c) {
      var max = parseFloat(c.getAttribute("data-tilt-max")) || 4, raf = 0, rx = 0, ry = 0;
      function poser() { c.style.transform = "translateY(-4px) rotateX(" + rx + "deg) rotateY(" + ry + "deg)"; raf = 0; }
      c.addEventListener("pointermove", function (e) {
        var b = c.getBoundingClientRect();
        ry = ((e.clientX - b.left) / b.width - 0.5) * max * 2;
        rx = -((e.clientY - b.top) / b.height - 0.5) * max * 2;
        if (!raf) raf = window.requestAnimationFrame(poser);
      });
      c.addEventListener("pointerenter", function () { c.style.transition = "transform .15s ease, box-shadow .6s ease, border-color .4s ease, background-color .3s ease"; });
      c.addEventListener("pointerleave", function () { c.style.transition = ""; c.style.transform = ""; });
    });
  }
})();
