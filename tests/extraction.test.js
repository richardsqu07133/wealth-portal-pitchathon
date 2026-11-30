const test = require('node:test');
const assert = require('node:assert');
const seed = require('../js/data.js');
const Calc = require('../js/calc.js');
const Extraction = require('../js/extraction.js');

test('three sample documents, each with fields', () => {
  assert.deepStrictEqual(Extraction.DOCS.map(d => d.id), ['capital-call-northbeam', 'rent-roll-ny-office', 'bond-statement-treasury']);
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
  const tabs = ['overview', 'bonds', 'realestate', 'pevc'];
  for (const d of Extraction.DOCS) {
    assert.ok(Array.isArray(d.changes) && d.changes.length >= 1, d.id + ' has changes');
    assert.ok(d.changes.every(c => tabs.includes(c.tab) && c.text.length > 0), d.id + ' change entries');
  }
});
