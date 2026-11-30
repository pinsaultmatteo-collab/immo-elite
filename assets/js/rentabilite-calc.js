/* =========================================================
   Calculateur de rentabilité — moteur de calcul.
   Aucun accès à la page : uniquement des chiffres en entrée et en sortie,
   pour pouvoir être testé seul (scripts/test-rentabilite.mjs).

   Règles fiscales utilisées (revenus 2026, simplifiées) :
   - location nue : prélèvements sociaux 17,2 % ; micro-foncier = abattement 30 %,
     réservé aux loyers de 15 000 € par an au plus ;
   - location meublée : prélèvements sociaux 18,6 % ; micro-BIC = abattement 50 %,
     ou 30 % (recettes de 15 000 € au plus) pour un meublé de tourisme non classé ;
   - société à l'IS : 15 % jusqu'à 42 500 € de bénéfice, 25 % au-delà.
   À revoir chaque année avec la loi de finances.
   ========================================================= */
(function (root) {
  "use strict";

  var PS_NU = 0.172;
  var PS_MEUBLE = 0.186;
  var MICRO_FONCIER = { abattement: 0.30, plafond: 15000 };
  var MICRO_BIC = { abattement: 0.50, plafond: 77700 };
  var MICRO_BIC_TOURISME = { abattement: 0.30, plafond: 15000 };
  var IS = { seuil: 42500, reduit: 0.15, normal: 0.25 };
  var SEUIL_COTISATIONS_COURTE = 23000;
  var JOURS_PAR_MOIS = 365 / 12;

  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function pos(v) { return Math.max(0, num(v)); }
  function borne(v, min, max) { return Math.min(max, Math.max(min, v)); }

  /* Mensualité d'un crédit à taux fixe, hors assurance. */
  function mensualite(capital, tauxPct, annees) {
    var n = Math.round(pos(annees) * 12);
    var i = pos(tauxPct) / 100 / 12;
    capital = pos(capital);
    if (!capital || !n) return 0;
    if (!i) return capital / n;
    return capital * i / (1 - Math.pow(1 + i, -n));
  }

  /* Tableau d'amortissement, une ligne par année. */
  function echeancier(capital, tauxPct, annees) {
    var n = Math.round(pos(annees) * 12);
    var i = pos(tauxPct) / 100 / 12;
    var m = mensualite(capital, tauxPct, annees);
    var restant = pos(capital), lignes = [], interets = 0, rembourse = 0;
    for (var k = 1; k <= n; k++) {
      var part = restant * i;
      var cap = Math.min(restant, m - part);
      restant -= cap; interets += part; rembourse += cap;
      if (k % 12 === 0 || k === n) {
        lignes.push({ annee: Math.ceil(k / 12), interets: interets, capital: rembourse, restant: Math.max(0, restant) });
        interets = 0; rembourse = 0;
      }
    }
    return lignes;
  }

  function impotSocietes(benefice) {
    if (benefice <= 0) return 0;
    return IS.reduit * Math.min(benefice, IS.seuil) + IS.normal * Math.max(0, benefice - IS.seuil);
  }

  /* Régimes possibles selon la façon de louer. */
  function regimesDisponibles(s) {
    var meuble = s.mode === "courte" || !!s.meuble;
    return meuble ? ["aucun", "microBic", "reelBic", "is"] : ["aucun", "microFoncier", "reelFoncier", "is"];
  }

  /* Calcul complet. `o` permet de faire varier une hypothèse sans toucher aux saisies :
     { prix, mode, loyers (coefficient), taux (points en plus), travaux (coefficient), occupation (points en plus) } */
  function compute(s, o) {
    o = o || {};
    var mode = o.mode || s.mode || "longue";

    /* --- 1. Coût du projet --- */
    var prix = pos(o.prix != null ? o.prix : (pos(s.prixNegocie) || pos(s.prixAffiche)));
    var agence = pos(s.agence);
    var notaire = prix * pos(s.notairePct) / 100;
    var travaux = pos(s.travaux) * (o.travaux != null ? o.travaux : 1);
    var meubles = pos(s.meubles);
    var fraisBanque = pos(s.fraisBanque);
    var coutBien = prix + agence + notaire + travaux + meubles;
    var coutTotal = coutBien + fraisBanque;

    /* --- 2. Financement --- */
    var apport = Math.min(pos(s.apport), coutTotal);
    var emprunt = coutTotal - apport;
    var duree = pos(s.duree);
    var taux = pos(pos(s.taux) + num(o.taux));
    var mCredit = mensualite(emprunt, taux, duree);
    var mAssurance = duree ? emprunt * pos(s.assurance) / 100 / 12 : 0;
    var ech = echeancier(emprunt, taux, duree);
    var interetsTotal = 0;
    for (var e = 0; e < ech.length; e++) interetsTotal += ech[e].interets;
    var interetsAn1 = ech.length ? ech[0].interets : 0;
    var assuranceAn = mAssurance * 12;
    var creditAn = (mCredit + mAssurance) * 12;

    /* --- 3. Revenus --- */
    var kLoyers = o.loyers != null ? o.loyers : 1;
    var rev = { mode: mode };
    if (mode === "courte") {
      var occupation = borne(pos(s.occupation) + num(o.occupation), 0, 100) / 100;
      var nuits = JOURS_PAR_MOIS * occupation;
      var sejours = nuits / Math.max(1, pos(s.sejour) || 1);
      var caNuits = nuits * pos(s.nuit) * kLoyers;
      var menageFacture = sejours * pos(s.menageFacture);
      var autres = pos(s.autresLoyers);
      rev.nuitsMois = nuits;
      rev.sejoursMois = sejours;
      rev.nuitsAn = caNuits * 12;
      rev.menageFactureAn = menageFacture * 12;
      rev.longTermeAn = autres * 12;
      rev.courteAn = (caNuits + menageFacture) * 12;
      rev.total = rev.courteAn + rev.longTermeAn;
      rev.plateformeAn = rev.courteAn * pos(s.commission) / 100;
      rev.menageCoutAn = sejours * pos(s.menageCout) * 12;
      rev.conciergerieAn = rev.nuitsAn * pos(s.conciergerie) / 100;
    } else {
      var loyers = 0, lots = s.lots || [];
      for (var l = 0; l < lots.length; l++) loyers += pos(lots[l] && lots[l].loyer);
      loyers *= kLoyers;
      rev.loyersMois = loyers;
      rev.longTermeAn = loyers * 12;
      rev.courteAn = 0;
      rev.total = loyers * 12;
    }
    var revenus = rev.total;

    /* --- 4. Charges annuelles --- */
    var lignes = [];
    function charge(cle, libelle, montant) { if (montant > 0) lignes.push({ cle: cle, libelle: libelle, montant: montant }); }
    charge("taxeFonciere", "Taxe foncière", pos(s.taxeFonciere));
    charge("copro", "Charges de copropriété", pos(s.copro));
    charge("pno", "Assurance propriétaire", pos(s.pno));
    charge("gestion", "Gestion locative", rev.longTermeAn * pos(s.gestion) / 100);
    charge("gli", "Assurance loyers impayés", rev.longTermeAn * pos(s.gli) / 100);
    if (mode === "courte") {
      charge("plateforme", "Commission de la plateforme", rev.plateformeAn);
      charge("menage", "Ménage", rev.menageCoutAn);
      charge("conciergerie", "Conciergerie", rev.conciergerieAn);
    }
    charge("abonnements", "Eau, électricité, internet", pos(s.abonnements) * 12);
    charge("comptable", "Comptable", pos(s.comptable));
    charge("cfe", "CFE", pos(s.cfe));
    charge("autres", "Autres charges", pos(s.autresCharges));
    charge("provision", "Provision vacance et imprévus", revenus * pos(s.provision) / 100);
    var charges = 0;
    for (var c = 0; c < lignes.length; c++) charges += lignes[c].montant;

    var cashAvant = revenus - charges - creditAn;

    /* --- 5. Impôts : chaque régime est estimé, la page affiche celui qui est choisi --- */
    var tmi = borne(pos(s.tmi), 0, 100) / 100;
    var terrain = borne(pos(s.terrainPct), 0, 100) / 100;
    var amort = {
      bati: pos(s.dureeBati) ? (prix + agence + notaire) * (1 - terrain) / pos(s.dureeBati) : 0,
      travaux: pos(s.dureeTravaux) ? travaux / pos(s.dureeTravaux) : 0,
      meubles: pos(s.dureeMeubles) ? meubles / pos(s.dureeMeubles) : 0
    };
    amort.total = amort.bati + amort.travaux + amort.meubles;

    var resultat = revenus - charges - interetsAn1 - assuranceAn; // avant amortissement
    var tourisme = mode === "courte" && !s.classe;
    var microBic = tourisme ? MICRO_BIC_TOURISME : MICRO_BIC;
    var amortUtilise = Math.min(amort.total, Math.max(0, resultat));
    var impots = {
      aucun: { impot: 0, base: 0, possible: true },
      microFoncier: {
        abattement: MICRO_FONCIER.abattement, plafond: MICRO_FONCIER.plafond,
        base: revenus * (1 - MICRO_FONCIER.abattement),
        possible: revenus <= MICRO_FONCIER.plafond
      },
      reelFoncier: { base: resultat, possible: true },
      microBic: {
        abattement: microBic.abattement, plafond: microBic.plafond,
        base: revenus * (1 - microBic.abattement),
        possible: revenus <= microBic.plafond
      },
      reelBic: { base: Math.max(0, resultat) - amortUtilise, amortUtilise: amortUtilise, possible: true },
      is: { base: resultat - amort.total, possible: true }
    };
    impots.microFoncier.impot = impots.microFoncier.base * (tmi + PS_NU);
    impots.reelFoncier.impot = Math.max(0, impots.reelFoncier.base) * (tmi + PS_NU);
    impots.microBic.impot = impots.microBic.base * (tmi + PS_MEUBLE);
    impots.reelBic.impot = impots.reelBic.base * (tmi + PS_MEUBLE);
    impots.is.impot = impotSocietes(impots.is.base);

    var dispo = regimesDisponibles({ mode: mode, meuble: s.meuble });
    var regime = dispo.indexOf(s.regime) >= 0 ? s.regime : "aucun";
    var impot = impots[regime].impot;
    var cashApres = cashAvant - impot;

    /* --- 6. Valeur après travaux --- */
    var surface = pos(s.surface);
    var valeur = surface * pos(s.prixM2Revente);
    var revente = {
      valeur: valeur,
      marge: valeur - coutTotal,
      margePct: coutTotal ? (valeur - coutTotal) / coutTotal : 0
    };

    return {
      mode: mode, prix: prix, agence: agence, notaire: notaire, travaux: travaux, meubles: meubles, fraisBanque: fraisBanque,
      coutBien: coutBien, coutTotal: coutTotal,
      prixM2: surface ? prix / surface : 0, revientM2: surface ? coutTotal / surface : 0,
      remise: pos(s.prixAffiche) ? 1 - prix / pos(s.prixAffiche) : 0,
      apport: apport, emprunt: emprunt, duree: duree, taux: taux,
      mensualiteCredit: mCredit, mensualiteAssurance: mAssurance, mensualite: mCredit + mAssurance,
      creditAn: creditAn, interetsTotal: interetsTotal, interetsAn1: interetsAn1, assuranceAn: assuranceAn,
      coutCredit: interetsTotal + assuranceAn * duree, echeancier: ech,
      rev: rev, revenus: revenus, lignesCharges: lignes, charges: charges,
      cashAvant: cashAvant, cashAvantMois: cashAvant / 12,
      amort: amort, resultat: resultat, impots: impots, regimes: dispo, regime: regime, impot: impot,
      cashApres: cashApres, cashApresMois: cashApres / 12,
      cash: cashApres, cashMois: cashApres / 12,
      rentaBrute: coutTotal ? revenus / coutTotal : 0,
      rentaNette: coutTotal ? (revenus - charges) / coutTotal : 0,
      rentaNetteNette: coutTotal ? (revenus - charges - impot) / coutTotal : 0,
      rendementApport: apport > 0 ? cashApres / apport : null,
      cotisationsCourte: mode === "courte" && rev.courteAn > SEUIL_COTISATIONS_COURTE,
      revente: revente
    };
  }

  /* Prix d'achat maximum pour atteindre un cashflow mensuel donné, tout le reste inchangé.
     Renvoie { prix } ou { impossible: true } (même gratuit, l'objectif n'est pas atteint). */
  function prixCible(s, cibleMois) {
    cibleMois = num(cibleMois);
    function ecart(p) { return compute(s, { prix: p }).cashMois - cibleMois; }
    if (ecart(0) < 0) return { impossible: true };
    var bas = 0;
    var haut = Math.max(pos(s.prixAffiche), pos(s.prixNegocie), 50000) * 4;
    if (ecart(haut) >= 0) return { prix: haut, plafond: true };
    for (var i = 0; i < 60; i++) {
      var milieu = (bas + haut) / 2;
      if (ecart(milieu) >= 0) bas = milieu; else haut = milieu;
    }
    return { prix: Math.floor(bas / 100) * 100 };
  }

  /* Quatre scénarios défavorables, pour voir si le dossier tient. */
  function stress(s) {
    var courte = s.mode === "courte";
    var cas = [
      { cle: "loyers", libelle: courte ? "Prix par nuit 10 % plus bas" : "Loyers 10 % plus bas", o: { loyers: 0.9 } },
      courte
        ? { cle: "vacance", libelle: "Occupation 15 points plus basse", o: { occupation: -15 } }
        : { cle: "vacance", libelle: "Deux mois sans locataire dans l'année", o: { loyers: 10 / 12 } },
      { cle: "taux", libelle: "Taux du crédit 1 point plus haut", o: { taux: 1 } },
      { cle: "travaux", libelle: "Travaux 20 % plus chers", o: { travaux: 1.2 } }
    ];
    var base = compute(s).cashMois;
    return cas.map(function (c) {
      var v = compute(s, c.o).cashMois;
      return { cle: c.cle, libelle: c.libelle, cashMois: v, ecart: v - base };
    });
  }

  root.IERenta = {
    compute: compute, mensualite: mensualite, echeancier: echeancier, prixCible: prixCible, stress: stress,
    regimesDisponibles: regimesDisponibles, impotSocietes: impotSocietes,
    TAUX: { psNu: PS_NU, psMeuble: PS_MEUBLE, is: IS, microFoncier: MICRO_FONCIER, microBic: MICRO_BIC, microBicTourisme: MICRO_BIC_TOURISME }
  };
})(typeof window !== "undefined" ? window : globalThis);
