/* Tests hors ligne du moteur du calculateur de rentabilité.
   Lancer : node scripts/test-rentabilite.mjs */
import assert from "node:assert/strict";
await import("../assets/js/rentabilite-calc.js");
const R = globalThis.IERenta;

let ok = 0;
function test(nom, fn) { fn(); ok++; console.log("  ✓ " + nom); }
const proche = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b} (tolérance ${tol})`);

const base = {
  surface: 35, prixAffiche: 92000, prixNegocie: 82000, agence: 0, notairePct: 8, travaux: 15000, meubles: 3500,
  apport: 8000, fraisBanque: 1200, duree: 25, taux: 3.6, assurance: 0.3,
  mode: "longue", meuble: true, lots: [{ nom: "Appartement", loyer: 690 }],
  nuit: 0, occupation: 60, sejour: 3, menageFacture: 0, menageCout: 0, commission: 15, conciergerie: 0, autresLoyers: 0, classe: false,
  taxeFonciere: 750, copro: 480, pno: 140, provision: 10, gestion: 0, gli: 0, comptable: 0, cfe: 0, abonnements: 0, autresCharges: 0,
  regime: "aucun", tmi: 30, terrainPct: 15, dureeBati: 30, dureeTravaux: 10, dureeMeubles: 7,
  prixM2Revente: 3500
};
const avec = (x) => Object.assign({}, base, x);

console.log("\nCrédit");
test("100 000 € à 3 % sur 20 ans = 554,60 €/mois", () => proche(R.mensualite(100000, 3, 20), 554.60));
test("taux nul : capital divisé par le nombre de mois", () => proche(R.mensualite(120000, 0, 20), 500));
test("pas de capital ou pas de durée : 0", () => { assert.equal(R.mensualite(0, 3, 20), 0); assert.equal(R.mensualite(1000, 3, 0), 0); });
test("le tableau d'amortissement rembourse tout le capital", () => {
  const e = R.echeancier(308200, 3.5, 20);
  assert.equal(e.length, 20);
  proche(e.reduce((t, l) => t + l.capital, 0), 308200, 0.5);
  proche(e[19].restant, 0, 0.5);
});
test("prévisionnel de Mattéo : 308 200 € à 3,5 % sur 20 ans, mensualité proche de son tableau", () => {
  const m = R.mensualite(308200, 3.5, 20);
  assert.ok(m > 1780 && m < 1810, String(m)); // son tableau donne 1 807 € (annuité ÷ 12)
});

console.log("\nCoût et financement");
const r = R.compute(base);
test("frais de notaire = 8 % du prix négocié", () => proche(r.notaire, 6560));
test("coût total = prix + notaire + travaux + meubles + frais de banque", () => proche(r.coutTotal, 82000 + 6560 + 15000 + 3500 + 1200));
test("emprunt = coût total − apport", () => proche(r.emprunt, 108260 - 8000));
test("remise négociée et prix au m²", () => { proche(r.remise, 1 - 82000 / 92000, 1e-9); proche(r.prixM2, 82000 / 35); });
test("sans prix négocié, le calcul prend le prix affiché", () => proche(R.compute(avec({ prixNegocie: 0 })).prix, 92000));
test("apport supérieur au coût : aucun emprunt, aucune mensualité", () => {
  const x = R.compute(avec({ apport: 500000 }));
  assert.equal(x.emprunt, 0); assert.equal(x.mensualite, 0);
});

console.log("\nLoyers, charges, cashflow");
test("loyers annuels et provision de 10 %", () => {
  proche(r.revenus, 8280);
  proche(r.charges, 750 + 480 + 140 + 828);
});
test("cashflow = loyers − charges − crédit", () => proche(r.cashAvant, r.revenus - r.charges - r.creditAn, 1e-6));
test("rentabilité brute et nette rapportées au coût total", () => {
  proche(r.rentaBrute, 8280 / 108260, 1e-9);
  proche(r.rentaNette, (8280 - r.charges) / 108260, 1e-9);
});
test("plusieurs lots s'additionnent", () => proche(R.compute(avec({ lots: [{ loyer: 1800 }, { loyer: 700 }, { loyer: 700 }] })).revenus, 38400));
test("courte durée : nuits, ménage, commission", () => {
  const c = R.compute(avec({ mode: "courte", nuit: 70, occupation: 60, sejour: 3, menageFacture: 35, menageCout: 35, commission: 15 }));
  const nuits = 365 / 12 * 0.6;
  proche(c.rev.nuitsMois, nuits, 1e-9);
  proche(c.rev.courteAn, (nuits * 70 + nuits / 3 * 35) * 12, 1e-6);
  proche(c.rev.plateformeAn, c.rev.courteAn * 0.15, 1e-6);
  proche(c.rev.menageCoutAn, nuits / 3 * 35 * 12, 1e-6);
});

console.log("\nImpôts");
test("micro-foncier : 70 % des loyers × (TMI + 17,2 %)", () => {
  const x = R.compute(avec({ meuble: false, regime: "microFoncier" }));
  proche(x.impot, 8280 * 0.7 * (0.30 + 0.172), 1e-6);
  assert.ok(x.impots.microFoncier.possible);
});
test("micro-foncier impossible au-delà de 15 000 € de loyers", () => assert.equal(R.compute(avec({ meuble: false, lots: [{ loyer: 1300 }] })).impots.microFoncier.possible, false));
test("micro-BIC meublé : abattement de 50 %, prélèvements sociaux à 18,6 %", () => proche(R.compute(avec({ regime: "microBic" })).impot, 8280 * 0.5 * (0.30 + 0.186), 1e-6));
test("micro-BIC courte durée non classée : 30 % ; classée : 50 %", () => {
  const c = { mode: "courte", nuit: 40, occupation: 50, regime: "microBic" };
  assert.equal(R.compute(avec(c)).impots.microBic.abattement, 0.30);
  assert.equal(R.compute(avec(Object.assign({ classe: true }, c))).impots.microBic.abattement, 0.50);
});
test("LMNP réel : l'amortissement ne crée pas de déficit", () => {
  const x = R.compute(avec({ regime: "reelBic" }));
  assert.ok(x.amort.total > x.resultat && x.resultat > 0);
  assert.equal(x.impot, 0);
});
test("réel foncier : résultat négatif, pas d'impôt", () => assert.equal(R.compute(avec({ meuble: false, regime: "reelFoncier", lots: [{ loyer: 200 }] })).impot, 0));
test("IS : 15 % jusqu'à 42 500 €, 25 % au-delà", () => {
  proche(R.impotSocietes(10000), 1500);
  proche(R.impotSocietes(52500), 42500 * 0.15 + 10000 * 0.25);
  assert.equal(R.impotSocietes(-500), 0);
});
test("un régime impossible pour ce type de location est ignoré", () => {
  const x = R.compute(avec({ meuble: true, regime: "microFoncier" }));
  assert.equal(x.regime, "aucun"); assert.equal(x.impot, 0);
});
test("le cashflow affiché tient compte de l'impôt du régime choisi", () => {
  const x = R.compute(avec({ regime: "microBic" }));
  proche(x.cash, x.cashAvant - x.impot, 1e-9);
});

console.log("\nPrix à viser et scénarios");
test("au prix trouvé, le cashflow atteint l'objectif ; 1 000 € plus cher, non", () => {
  const p = R.prixCible(base, 0);
  assert.ok(p.prix > 0 && p.prix < 82000, String(p.prix));
  assert.ok(R.compute(base, { prix: p.prix }).cashMois >= 0);
  assert.ok(R.compute(base, { prix: p.prix + 1000 }).cashMois < 0);
});
test("objectif inatteignable même à prix nul", () => assert.ok(R.prixCible(avec({ lots: [{ loyer: 50 }] }), 0).impossible));
test("les quatre scénarios défavorables font tous baisser le cashflow", () => {
  const s = R.stress(base);
  assert.equal(s.length, 4);
  s.forEach((c) => assert.ok(c.ecart < 0, c.libelle));
});

console.log("\nValeur après travaux");
test("valeur = surface × prix du marché, écart avec le coût total", () => {
  proche(r.revente.valeur, 35 * 3500);
  proche(r.revente.marge, 35 * 3500 - r.coutTotal, 1e-6);
});

console.log(`\n${ok} tests passés.\n`);
