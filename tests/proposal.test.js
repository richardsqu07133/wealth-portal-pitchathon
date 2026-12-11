const test = require('node:test');
const assert = require('node:assert');
const seed = require('../js/data.js');
const A = require('../js/assumptions.js');
const Proposal = require('../js/proposal.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' not within ' + tol + ' of ' + b);
const row = (plan, id) => plan.rows.find(r => r.id === id);
const MIXES = [
  seed.targets,
  { equities: 20, bonds: 25, realEstate: 30, pevc: 22.5, cash: 2.5 },
  { equities: 30, bonds: 17.5, realEstate: 25, pevc: 25, cash: 2.5 }
];

test('assumptions are labeled illustrative and cover every class', () => {
  assert.strictEqual(A.label, 'Illustrative, hypothetical');
  for (const id of ['equities', 'bonds', 'realEstate', 'pevc', 'cash']) {
    const c = A.classes[id];
    for (const k of ['expectedReturn', 'volatility', 'yield', 'maxDrawdown']) assert.strictEqual(typeof c[k], 'number', id + '.' + k);
    assert.strictEqual(typeof c.illiquid, 'boolean');
  }
  assert.strictEqual(A.classes.realEstate.illiquid, true);
  assert.strictEqual(A.classes.pevc.illiquid, true);
  assert.strictEqual(A.classes.equities.illiquid, false);
});

test('start copies the target mix without sharing the object', () => {
  const s = Proposal.start(seed);
  assert.deepStrictEqual(s, seed.targets);
  s.equities = 99;
  assert.strictEqual(seed.targets.equities, 35);
});

test('validate requires a total of exactly 100 and sensible numbers', () => {
  assert.deepStrictEqual(Proposal.validate(seed.targets), { total: 100, remaining: 0, ok: true });
  const v = Proposal.validate({ ...seed.targets, equities: 34 });
  assert.strictEqual(v.ok, false);
  near(v.remaining, 1, 1e-9);
  assert.strictEqual(Proposal.validate({ ...seed.targets, equities: -5 }).ok, false);
  assert.strictEqual(Proposal.validate({ ...seed.targets, equities: NaN }).ok, false);
  assert.ok(Proposal.validate({ ...seed.targets, equities: 'abc' }).error);
});

test('goal changes match the target math with no new money', () => {
  const plan = Proposal.plan(seed, seed.targets, 0);
  near(row(plan, 'equities').change, 150000, 0.01);
  near(row(plan, 'bonds').change, 347650, 0.01);
  near(row(plan, 'realEstate').change, -300000, 0.01);
  near(row(plan, 'pevc').change, -197650, 0.01);
  near(row(plan, 'cash').change, 0, 0.01);
});

test('with no new money nothing is traded now; everything is later', () => {
  const plan = Proposal.plan(seed, seed.targets, 0);
  for (const r of plan.rows) { near(r.now, 0, 0.01, r.id + ' now'); near(r.later, r.change, 0.01, r.id + ' later'); }
});

test('now + later equals the change, now sums to the new money, later sums to zero (several mixes)', () => {
  for (const mix of MIXES) for (const nm of [0, 100000, 250000]) {
    const plan = Proposal.plan(seed, mix, nm);
    near(plan.rows.reduce((s, r) => s + r.now, 0), nm, 0.01, 'sum now');
    near(plan.rows.reduce((s, r) => s + r.later, 0), 0, 0.01, 'sum later');
    near(plan.rows.reduce((s, r) => s + r.change, 0), nm, 0.01, 'sum change');
    for (const r of plan.rows) near(r.now + r.later, r.change, 0.01, r.id);
  }
});

test('hard-to-sell holdings are never reduced now, with or without new money', () => {
  for (const nm of [0, 250000, 1000000]) {
    const plan = Proposal.plan(seed, seed.targets, nm);
    assert.ok(row(plan, 'realEstate').now >= -0.01, 'real estate now ' + nm);
    assert.ok(row(plan, 'pevc').now >= -0.01, 'private investments now ' + nm);
  }
});

test('new money goes to hard-to-sell increases first', () => {
  const plan = Proposal.plan(seed, MIXES[2], 100000);
  near(row(plan, 'pevc').change, 127350, 0.01);
  near(row(plan, 'pevc').now, 100000, 0.01);
  near(row(plan, 'pevc').later, 27350, 0.01);
  // equities are 20,000 above their 30% goal, so only that excess is sold; none of the new money goes there
  near(row(plan, 'equities').now, -20000, 0.01);
});

test('liquid classes above their goal pay for liquid classes below it', () => {
  const plan = Proposal.plan(seed, MIXES[1], 0);
  near(row(plan, 'equities').now, -450000, 0.01);
  near(row(plan, 'bonds').now, 450000, 0.01);
  near(row(plan, 'realEstate').now, 0, 0.01);
});

test('metrics for a single class equal that class assumptions', () => {
  const m = Proposal.metrics({ equities: 100, bonds: 0, realEstate: 0, pevc: 0, cash: 0 });
  near(m.expectedReturn, A.classes.equities.expectedReturn, 1e-9);
  near(m.volatility, A.classes.equities.volatility, 1e-9);
  near(m.yield, A.classes.equities.yield, 1e-9);
  near(m.maxDrawdown, A.classes.equities.maxDrawdown, 1e-9);
  near(m.hardToSellShare, 0, 1e-9);
});

test('metrics: mixing lowers volatility below the weighted average and counts hard-to-sell share', () => {
  const half = Proposal.metrics({ equities: 50, bonds: 0, realEstate: 0, pevc: 0, cash: 50 });
  near(half.volatility, Math.sqrt(0.25 * 16 * 16 + 0.25 * 0.5 * 0.5), 1e-9);
  const m = Proposal.metrics({ equities: 0, bonds: 0, realEstate: 60, pevc: 40, cash: 0 });
  near(m.hardToSellShare, 100, 1e-9);
  const cur = Proposal.metrics({ equities: 31.25, bonds: 11.31, realEstate: 32.5, pevc: 22.44, cash: 2.5 });
  const goal = Proposal.metrics(seed.targets);
  assert.ok(goal.hardToSellShare < cur.hardToSellShare);
  near(goal.hardToSellShare, 42.5, 1e-9);
});

test('reasons: one per changed class, in plain words with the numbers', () => {
  const plan = Proposal.plan(seed, seed.targets, 0);
  const rs = Proposal.reasons(seed, plan);
  assert.deepStrictEqual(rs.map(r => r.id), ['equities', 'bonds', 'realEstate', 'pevc']);
  const re = rs.find(r => r.id === 'realEstate');
  assert.ok(re.text.includes('32.5%') && re.text.includes('25.0%'), re.text);
  assert.ok(re.text.includes('hard to sell') && re.text.includes('gradually'), re.text);
  assert.strictEqual(re.when, 'Gradual');
  assert.strictEqual(rs.find(r => r.id === 'equities').when, 'Later');
});

test('reasons: no change means no reasons', () => {
  const same = {};
  for (const r of Proposal.plan(seed, seed.targets, 0).rows) same[r.id] = r.currentPct;
  assert.deepStrictEqual(Proposal.reasons(seed, Proposal.plan(seed, same, 0)), []);
});
