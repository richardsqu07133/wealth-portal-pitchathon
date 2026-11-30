const test = require('node:test');
const assert = require('node:assert');
const seed = require('../js/data.js');
const Calc = require('../js/calc.js');
const Extraction = require('../js/extraction.js');

test('nine sample documents, each with fields', () => {
  assert.deepStrictEqual(Extraction.DOCS.map(d => d.id), ['capital-call-northbeam', 'rent-roll-ny-office', 'bond-statement-treasury', 'distribution-notice-apex', 'nav-statement-harbor', 'mortgage-statement-boston', 'appraisal-newyork-office', 'custodian-statement-equities', 'bond-call-notice-apple']);
  assert.ok(Extraction.DOCS.every(d => d.filename.endsWith('.pdf') && Object.keys(d.fields).length >= 3));
});

test('approving the capital call raises calls due in 90 days to 135,000 and does not mutate the input', () => {
  const before = JSON.stringify(seed);
  const r = Extraction.approve(seed, 'capital-call-northbeam');
  assert.strictEqual(r.applied, true);
  assert.strictEqual(Calc.callsDue(r.portfolio, 90), 135000);
  assert.strictEqual(JSON.stringify(seed), before);
  assert.deepStrictEqual(r.portfolio.appliedDocs, ['capital-call-northbeam']);
});

test('approving the same document twice changes nothing (Review Focus 4)', () => {
  const once = Extraction.approve(seed, 'capital-call-northbeam');
  const twice = Extraction.approve(once.portfolio, 'capital-call-northbeam');
  assert.strictEqual(twice.applied, false);
  assert.deepStrictEqual(twice.portfolio, once.portfolio);
  assert.strictEqual(Calc.callsDue(twice.portfolio, 90), 135000);
});

test('unknown document id is a no-op', () => {
  const r = Extraction.approve(seed, 'nope');
  assert.strictEqual(r.applied, false);
  assert.deepStrictEqual(r.portfolio, seed);
});

test('rent roll clears the occupancy alert but not the stale appraisal', () => {
  const r = Extraction.approve(seed, 'rent-roll-ny-office').portfolio;
  const kinds = Calc.alerts(r).map(a => a.kind);
  assert.ok(!kinds.includes('occupancy'));
  assert.ok(kinds.includes('stale-appraisal'));
});

test('bond statement updates the Treasury price to 99.5', () => {
  const r = Extraction.approve(seed, 'bond-statement-treasury').portfolio;
  assert.strictEqual(r.bonds.find(b => b.type === 'Treasury').price, 99.5);
  assert.strictEqual(Math.round(Calc.classValue(r, 'bonds')), 452950);
});

test('every document lists which tabs it changes', () => {
  const tabs = ['overview', 'equities', 'bonds', 'realestate', 'pevc'];
  for (const d of Extraction.DOCS) {
    assert.ok(Array.isArray(d.changes) && d.changes.length >= 1, d.id + ' has changes');
    assert.ok(d.changes.every(c => tabs.includes(c.tab) && c.text.length > 0), d.id + ' change entries');
  }
});

const ap = id => Extraction.approve(seed, id).portfolio;

test('distribution notice moves $40,000 from Apex NAV to cash and keeps the total', () => {
  const r = ap('distribution-notice-apex');
  const apex = r.pevc.funds.find(f => f.id === 'apex');
  assert.strictEqual(r.cash, 140000);
  assert.strictEqual(apex.distributions, 100000);
  assert.strictEqual(apex.nav, 372000);
  assert.strictEqual(Calc.total(r), 4000000);
});

test('NAV statement raises Harbor NAV to 318,000', () => {
  const r = ap('nav-statement-harbor');
  assert.strictEqual(r.pevc.funds.find(f => f.id === 'harbor').nav, 318000);
  assert.strictEqual(Calc.total(r), 4012350);
});

test('mortgage statement cuts Boston debt to 480,000', () => {
  const r = ap('mortgage-statement-boston');
  assert.strictEqual(r.realEstate.find(x => x.id === 'boston').debt, 480000);
  assert.strictEqual(Math.round(Calc.classValue(r, 'realEstate')), 1320000);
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

test('custodian statement updates AAPL and NVDA prices', () => {
  const r = ap('custodian-statement-equities');
  const px = t => r.equities.holdings.find(h => h.ticker === t).price;
  assert.strictEqual(px('AAPL'), 230);
  assert.strictEqual(px('NVDA'), 130);
  assert.strictEqual(Math.round(Calc.classValue(r, 'equities')), 1259000);
});

test('bond call notice removes the Apple bond and moves 100,000 to cash', () => {
  const r = ap('bond-call-notice-apple');
  assert.strictEqual(r.bonds.length, 2);
  assert.ok(!r.bonds.some(b => b.issuer === 'Apple Inc.'));
  assert.strictEqual(r.cash, 200000);
  assert.strictEqual(Math.round(Calc.classValue(r, 'bonds')), 354550);
});

test('every document is idempotent and never mutates its input', () => {
  for (const d of Extraction.DOCS) {
    const before = JSON.stringify(seed);
    const once = Extraction.approve(seed, d.id);
    assert.strictEqual(JSON.stringify(seed), before, d.id + ' mutated input');
    const twice = Extraction.approve(once.portfolio, d.id);
    assert.strictEqual(twice.applied, false, d.id);
    assert.deepStrictEqual(twice.portfolio, once.portfolio, d.id);
  }
});
