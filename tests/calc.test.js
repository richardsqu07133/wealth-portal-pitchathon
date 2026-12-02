const test = require('node:test');
const assert = require('node:assert');
const seed = require('../js/data.js');
const Calc = require('../js/calc.js');

const fresh = () => structuredClone(seed);
const row = (p, id) => Calc.allocation(p).find(r => r.id === id);
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test('allocation current and drift match the team doc', () => {
  assert.strictEqual(Calc.total(seed), 4000000);
  near(row(seed, 'realEstate').current, 32.5, 1e-9);
  near(row(seed, 'realEstate').drift, 7.5, 1e-9);
  near(row(seed, 'equities').current, 31.25, 1e-9);
  near(row(seed, 'equities').drift, -3.75, 1e-9);
  near(row(seed, 'bonds').current, 11.31, 0.01);
  near(row(seed, 'bonds').drift, -8.69, 0.01);
});

test('callsDue counts only calls inside the window', () => {
  assert.strictEqual(Calc.callsDue(seed, 90), 75000);
  assert.strictEqual(Calc.callsDue(seed, 365), 175000);
});

test('nextDollar reserves calls then splits across underweight classes', () => {
  const r = Calc.nextDollar(seed, 100000);
  assert.strictEqual(r.reserved, 75000);
  assert.deepStrictEqual(r.splits.map(s => s.id).sort(), ['bonds', 'equities']);
  const get = id => r.splits.find(s => s.id === id).amount;
  near(get('bonds'), 16631, 2);
  near(get('equities'), 8369, 2);
  const sum = r.splits.reduce((a, s) => a + s.amount, 0);
  assert.strictEqual(r.reserved + sum + r.unallocated, 100000);
  assert.ok(r.splits.every(s => Number.isInteger(s.amount)));
  assert.ok(r.splits.every(s => s.note === 'buy'));
  near(r.after.reduce((a, x) => a + x.current, 0), 100, 1e-9);
});

test('nextDollar never pushes a class past its target', () => {
  const r = Calc.nextDollar(seed, 2000000);
  const newTotal = 4000000 + 2000000;
  for (const s of r.splits) {
    const a = Calc.allocation(seed).find(x => x.id === s.id);
    const gap = a.target / 100 * newTotal - a.value;
    assert.ok(s.amount <= Math.ceil(gap), `${s.id} got ${s.amount}, gap ${gap}`);
  }
});

test('nextDollar with 0, negative, NaN or undefined returns an empty result (Review Focus 1)', () => {
  for (const bad of [0, -5, NaN, undefined, 'abc']) {
    const r = Calc.nextDollar(seed, bad);
    assert.strictEqual(r.reserved, 0);
    assert.deepStrictEqual(r.splits, []);
    assert.strictEqual(r.unallocated, 0);
  }
});

test('nothing underweight returns everything after reserve as unallocated (Review Focus 2)', () => {
  const p = fresh();
  p.targets = { equities: 0, bonds: 0, realEstate: 0, pevc: 0, cash: 100 };
  const r = Calc.nextDollar(p, 100000);
  assert.deepStrictEqual(r.splits, []);
  assert.strictEqual(r.unallocated, 100000 - r.reserved);
});

test('reserve larger than the amount reserves it all (Review Focus 3)', () => {
  const r = Calc.nextDollar(seed, 50000);
  assert.strictEqual(r.reserved, 50000);
  assert.deepStrictEqual(r.splits, []);
  assert.strictEqual(r.unallocated, 0);
});

test('an underweight illiquid class is flagged "needs a deal"', () => {
  const p = fresh();
  p.targets = { equities: 0, bonds: 0, realEstate: 100, pevc: 0, cash: 0 };
  const r = Calc.nextDollar(p, 100000);
  const s = r.splits.find(x => x.id === 'realEstate');
  assert.ok(s);
  assert.strictEqual(s.note, 'needs a deal');
});

test('alerts for the seed portfolio cover every kind', () => {
  const kinds = new Set(Calc.alerts(seed).map(a => a.kind));
  for (const k of ['drift', 'concentration', 'occupancy', 'stale-appraisal', 'loan-maturity', 'capital-call', 'tax-loss']) {
    assert.ok(kinds.has(k), `missing alert kind ${k}`);
  }
  const drift = Calc.alerts(seed).filter(a => a.kind === 'drift');
  assert.strictEqual(drift.length, 2); // real estate over, bonds under (threshold 5 pts)
  assert.ok(Calc.alerts(seed).find(a => a.kind === 'tax-loss').text.includes('2'));
});

test('isStale flags appraisals older than 12 months before asOf', () => {
  const ny = seed.realEstate.find(r => r.id === 'newyork');
  const boston = seed.realEstate.find(r => r.id === 'boston');
  assert.strictEqual(Calc.isStale(seed, ny), true);
  assert.strictEqual(Calc.isStale(seed, boston), false);
});

test('liquidity alert fires only when calls due in 90 days exceed cash', () => {
  assert.ok(!Calc.alerts(seed).some(a => a.kind === 'liquidity'));
  const p = fresh();
  p.pevc.calls.push({ fundId: 'northbeam', amount: 60000, due: '2027-01-20' });
  const a = Calc.alerts(p).find(x => x.kind === 'liquidity');
  assert.ok(a, 'expected a liquidity alert');
  assert.strictEqual(a.severity, 'warn');
  assert.ok(a.text.includes('$35,000'));
});

test('the private investments class is labeled in plain words, not PE/VC', () => {
  assert.strictEqual(row(seed, 'pevc').label, 'Private Investments');
});
