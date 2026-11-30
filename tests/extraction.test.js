const test = require('node:test');
const assert = require('node:assert');
const seed = require('../js/data.js');
const Calc = require('../js/calc.js');
const Extraction = require('../js/extraction.js');

const ap = id => Extraction.approve(seed, id).portfolio;

test('one sample document per asset class, each with fields', () => {
  assert.deepStrictEqual(Extraction.DOCS.map(d => d.id), ['trade-confirmation-aapl-trim', 'bond-call-notice-apple', 'appraisal-newyork-office', 'capital-call-northbeam']);
  assert.ok(Extraction.DOCS.every(d => d.filename.endsWith('.pdf') && Object.keys(d.fields).length >= 3));
});

test('every document lists which tabs it changes', () => {
  const tabs = ['overview', 'equities', 'bonds', 'realestate', 'pevc'];
  for (const d of Extraction.DOCS) {
    assert.ok(Array.isArray(d.changes) && d.changes.length >= 1, d.id + ' has changes');
    assert.ok(d.changes.every(c => tabs.includes(c.tab) && c.text.length > 0), d.id + ' change entries');
  }
});

test('AAPL trim sells 200 shares, adds 45,000 cash and clears the concentration alert', () => {
  const r = ap('trade-confirmation-aapl-trim');
  const aapl = r.equities.holdings.find(h => h.ticker === 'AAPL');
  assert.strictEqual(aapl.shares, 800);
  assert.strictEqual(aapl.cost, 144000);
  assert.strictEqual(r.cash, 145000);
  assert.strictEqual(Math.round(Calc.classValue(r, 'equities')), 1205000);
  assert.strictEqual(Calc.total(r), 4000000);
  assert.ok(!Calc.alerts(r).some(a => a.kind === 'concentration'));
});

test('bond call notice removes the Apple bond and moves 100,000 to cash', () => {
  const r = ap('bond-call-notice-apple');
  assert.strictEqual(r.bonds.length, 2);
  assert.ok(!r.bonds.some(b => b.issuer === 'Apple Inc.'));
  assert.strictEqual(r.cash, 200000);
  assert.strictEqual(Math.round(Calc.classValue(r, 'bonds')), 354550);
});

test('appraisal revalues the New York office and clears the stale alert', () => {
  const r = ap('appraisal-newyork-office');
  const ny = r.realEstate.find(x => x.id === 'newyork');
  assert.strictEqual(ny.value, 1800000);
  assert.strictEqual(ny.valuationDate, '2026-10-31');
  assert.strictEqual(ny.capRate, 7.8);
  assert.ok(!Calc.alerts(r).some(a => a.kind === 'stale-appraisal'));
  assert.strictEqual(Math.round(Calc.classValue(r, 'realEstate')), 1250000);
});

test('capital call raises calls due in 90 days to 135,000', () => {
  const r = Extraction.approve(seed, 'capital-call-northbeam');
  assert.strictEqual(r.applied, true);
  assert.strictEqual(Calc.callsDue(r.portfolio, 90), 135000);
  assert.deepStrictEqual(r.portfolio.appliedDocs, ['capital-call-northbeam']);
});

test('every document is idempotent and never mutates its input (Review Focus 4)', () => {
  for (const d of Extraction.DOCS) {
    const before = JSON.stringify(seed);
    const once = Extraction.approve(seed, d.id);
    assert.strictEqual(once.applied, true, d.id);
    assert.strictEqual(JSON.stringify(seed), before, d.id + ' mutated input');
    const twice = Extraction.approve(once.portfolio, d.id);
    assert.strictEqual(twice.applied, false, d.id);
    assert.deepStrictEqual(twice.portfolio, once.portfolio, d.id);
  }
});

test('unknown document id is a no-op', () => {
  const r = Extraction.approve(seed, 'nope');
  assert.strictEqual(r.applied, false);
  assert.deepStrictEqual(r.portfolio, seed);
});
