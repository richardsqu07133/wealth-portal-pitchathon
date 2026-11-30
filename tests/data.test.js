const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/data.js');

const eqValue = P.equities.holdings.reduce((s, h) => s + h.shares * h.price, 0);
const bondValue = P.bonds.reduce((s, b) => s + (b.par * b.price) / 100, 0);
const reEquity = P.realEstate.reduce((s, r) => s + r.ownership / 100 * (r.value - r.debt), 0);
const pevcNav = P.pevc.funds.reduce((s, f) => s + f.nav, 0);

test('class values sum to exactly 4,000,000', () => {
  assert.strictEqual(Math.round(eqValue), 1250000);
  assert.strictEqual(Math.round(bondValue), 452350);
  assert.strictEqual(Math.round(reEquity), 1300000);
  assert.strictEqual(P.cash, 100000);
  assert.strictEqual(pevcNav, 897650);
  assert.strictEqual(Math.round(eqValue + bondValue + reEquity + P.cash + pevcNav), 4000000);
});

test('targets sum to 100', () => {
  const sum = Object.values(P.targets).reduce((a, b) => a + b, 0);
  assert.strictEqual(sum, 100);
});

test('equity sectors match the team doc', () => {
  const sector = (s) => P.equities.holdings.filter(h => h.sector === s).reduce((a, h) => a + h.shares * h.price, 0);
  const aapl = P.equities.holdings.find(h => h.ticker === 'AAPL');
  assert.strictEqual(Math.round(sector('Technology') / eqValue * 100), 38);
  assert.strictEqual(Math.round(sector('Health Care') / eqValue * 100), 12);
  assert.strictEqual(Math.round(aapl.shares * aapl.price / eqValue * 100), 18);
});

test('real estate matches the team doc', () => {
  const val = P.realEstate.reduce((s, r) => s + r.ownership / 100 * r.value, 0);
  const debt = P.realEstate.reduce((s, r) => s + r.ownership / 100 * r.debt, 0);
  const noi = P.realEstate.reduce((s, r) => s + r.ownership / 100 * r.noi, 0);
  assert.strictEqual(Math.round(val), 2100000);
  assert.strictEqual(Math.round(debt), 800000);
  assert.strictEqual(Math.round(noi), 131000);
});

test('exactly 2 equity positions have cost > value', () => {
  const losers = P.equities.holdings.filter(h => h.cost > h.shares * h.price);
  assert.strictEqual(losers.length, 2);
});

test('unfunded commitment covers the calls', () => {
  const unfunded = P.pevc.funds.reduce((s, f) => s + (f.commitment - f.called), 0);
  const calls = P.pevc.calls.reduce((s, c) => s + c.amount, 0);
  assert.ok(unfunded >= calls);
  assert.ok(P.pevc.calls.every(c => P.pevc.funds.some(f => f.id === c.fundId)));
});

test('asOf is fixed', () => {
  assert.strictEqual(P.asOf, '2026-11-30');
  assert.strictEqual(P.client.name, 'J. Smith');
});

test('equities carry the doc mockup fields', () => {
  assert.strictEqual(P.equities.dayChangePct, 0.8);
  assert.deepStrictEqual(P.equities.performance.YTD, { portfolio: 14, sp500: 12 });
  assert.deepStrictEqual(Object.keys(P.equities.performance), ['1M', 'YTD', '1Y']);
  assert.strictEqual(P.equities.sectorTargets.Technology, 30);
  assert.deepStrictEqual(P.equities.nextDollar, { amount: 60000, to: ['Health Care', 'Industrials'] });
});
