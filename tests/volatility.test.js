const test = require('node:test');
const assert = require('node:assert');
const V = require('../js/volatility.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' not within ' + tol + ' of ' + b);
const TOL = 0.001; // 0.1 percentage points, in decimals

// Builds a dated series from percent values, so the cases read like the spec.
function monthly(pcts) { return { freq: 'monthly', returns: pcts.map((v, i) => ({ date: '2026-' + String(i + 1).padStart(2, '0') + '-28', value: v / 100 })) }; }
function quarterly(pcts) { return { freq: 'quarterly', returns: pcts.map((v, i) => ({ date: (2025 + Math.floor(i / 4)) + '-' + String((i % 4) * 3 + 3).padStart(2, '0') + '-30', value: v / 100 })) }; }

test('asset volatility: monthly 4, -2, 6, -4, 1 gives 14.3% a year', () => {
  near(V.assetVolatility(monthly([4, -2, 6, -4, 1])), 0.143, TOL);
});
test('asset volatility: monthly 1, 0, 2, -1, 0.5 gives 3.9% a year', () => {
  near(V.assetVolatility(monthly([1, 0, 2, -1, 0.5])), 0.039, TOL);
});
test('asset volatility: quarterly 2, 1.5, 2.5, 1, 3 gives 1.6% a year', () => {
  near(V.assetVolatility(quarterly([2, 1.5, 2.5, 1, 3])), 0.016, TOL);
});
test('periods per year: daily 252, monthly 12, quarterly 4', () => {
  assert.strictEqual(V.periodsPerYear('daily'), 252);
  assert.strictEqual(V.periodsPerYear('monthly'), 12);
  assert.strictEqual(V.periodsPerYear('quarterly'), 4);
  assert.throws(() => V.periodsPerYear('weekly'), /frequency/);
});
test('sample standard deviation divides by n-1', () => {
  near(V.stdev([0.04, -0.02, 0.06, -0.04, 0.01]), Math.sqrt(68 / 4) / 100, 1e-12);
});

test('bond volatility: duration 6, yield volatility 0.8 points gives 4.8%', () => {
  near(V.bondVolatility({ modifiedDuration: 6, yieldVolatility: 0.008 }), 0.048, TOL);
  assert.throws(() => V.bondVolatility({ modifiedDuration: -1, yieldVolatility: 0.008 }), /duration/);
  assert.throws(() => V.bondVolatility({ modifiedDuration: 6, yieldVolatility: NaN }), /yield volatility/);
});

test('portfolio volatility from volatilities: 60/40, 14.3% and 3.9%, correlation 0.2 gives 9.0%', () => {
  near(V.portfolioVolatilityFromVols([0.6, 0.4], [0.143, 0.039], 0.2), 0.09, TOL);
});
test('portfolio volatility from vols accepts a full correlation matrix', () => {
  const m = [[1, 0.2], [0.2, 1]];
  near(V.portfolioVolatilityFromVols([0.6, 0.4], [0.143, 0.039], m), 0.09, TOL);
});
test('perfect correlation gives the weighted average; negative correlation lowers risk', () => {
  near(V.portfolioVolatilityFromVols([0.5, 0.5], [0.2, 0.1], 1), 0.15, 1e-9);
  assert.ok(V.portfolioVolatilityFromVols([0.5, 0.5], [0.2, 0.1], -0.5) < 0.15);
});

test('unsmoothing: positive autocorrelation raises volatility and reports both numbers', () => {
  const s = quarterly([2, 2.2, 2.5, 2.1, 2.6, 2.4, 3, 2.8]);
  const r = V.realEstateVolatility(s);
  assert.ok(r.autocorrelation > 0 && r.unsmoothingApplied);
  assert.ok(r.unsmoothedVolatility > r.rawVolatility);
  near(r.rawVolatility, V.assetVolatility(s), 1e-12);
});
test('unsmoothing formula: r_true = (r - a * previous) / (1 - a)', () => {
  const vals = [0.01, 0.02, 0.03, 0.025, 0.035, 0.03];
  const u = V.unsmooth(vals);
  near(u.autocorrelation, 0.25, 1e-9);
  assert.strictEqual(u.returns.length, vals.length - 1);
  near(u.returns[0], (vals[1] - u.autocorrelation * vals[0]) / (1 - u.autocorrelation), 1e-12);
});
test('unsmoothing is skipped when autocorrelation is zero or negative', () => {
  const vals = [0.03, -0.02, 0.04, -0.03, 0.02, -0.01];
  const u = V.unsmooth(vals);
  assert.ok(u.autocorrelation <= 0);
  assert.strictEqual(u.applied, false);
  assert.deepStrictEqual(u.returns, vals);
  const r = V.realEstateVolatility(quarterly([3, -2, 4, -3, 2, -1]));
  assert.strictEqual(r.unsmoothingApplied, false);
  near(r.unsmoothedVolatility, r.rawVolatility, 1e-12);
});
test('unsmoothing: a steady trend gives autocorrelation 0.5, so it is unsmoothed and does not raise', () => {
  // The error for autocorrelation of 1 or more is kept as a safeguard, but this sample estimate stays below 1 for real data.
  const u = V.unsmooth([0.01, 0.02, 0.03, 0.04, 0.05, 0.06]);
  near(u.autocorrelation, 0.5, 1e-9);
  assert.strictEqual(u.applied, true);
});

test('errors: fewer than 3 returns', () => {
  assert.throws(() => V.assetVolatility(monthly([1, 2])), /at least 3/);
});
test('errors: missing values are rejected, never filled with zero', () => {
  for (const bad of [null, undefined, NaN, '', 'x']) {
    const s = monthly([1, 2, 3, 4]); s.returns[2].value = bad;
    assert.throws(() => V.assetVolatility(s), /missing|not a number/);
  }
});
test('errors: unknown frequency, bad date and duplicate date', () => {
  assert.throws(() => V.assetVolatility({ freq: 'weekly', returns: monthly([1, 2, 3]).returns }), /frequency/);
  const s = monthly([1, 2, 3]); s.returns[1].date = 'soon';
  assert.throws(() => V.assetVolatility(s), /date/);
  const d = monthly([1, 2, 3]); d.returns[1].date = d.returns[0].date;
  assert.throws(() => V.assetVolatility(d), /duplicate/);
});
test('errors: weights must sum to 1', () => {
  assert.throws(() => V.portfolioVolatilityFromVols([0.6, 0.5], [0.1, 0.1], 0), /sum to 1/);
  assert.throws(() => V.portfolioVolatilityFromVols([0.6, NaN], [0.1, 0.1], 0), /weights/);
  V.portfolioVolatilityFromVols([0.6, 0.4], [0.1, 0.1], 0); // exact sum is fine
});

test('compound: three monthly returns become one quarterly return, incomplete quarters are dropped', () => {
  const s = monthly([1, 2, 3, 4, 5]); // Jan..May: Q1 complete, Q2 has only 2 months
  const q = V.compound(s, 'quarterly');
  assert.strictEqual(q.freq, 'quarterly');
  assert.strictEqual(q.returns.length, 1);
  near(q.returns[0].value, 1.01 * 1.02 * 1.03 - 1, 1e-12);
  assert.strictEqual(q.returns[0].date, '2026-Q1');
});
test('compound: cannot go to a higher frequency', () => {
  assert.throws(() => V.compound(quarterly([1, 2, 3]), 'monthly'), /higher|lower/);
});

test('covariance: aligns on shared dates only and annualizes at the lowest frequency', () => {
  const m = monthly([2, -1, 3, 1, -2, 4, 1, 2, -1, 3, 0, 2]);          // 12 months = 4 quarters
  const q = quarterly([1, 2, -1, 3]);                                  // 2025 Q1..Q4 dates
  q.returns.forEach((r, i) => { r.date = '2026-' + String(i * 3 + 3).padStart(2, '0') + '-30'; });
  const c = V.covarianceMatrix([m, q]);
  assert.strictEqual(c.freq, 'quarterly');
  assert.strictEqual(c.keys.length, 4);
  assert.strictEqual(c.cov.length, 2);
  near(c.cov[0][1], c.cov[1][0], 1e-15);
  near(Math.sqrt(c.cov[1][1]), V.assetVolatility(q), 1e-12);
  assert.ok(c.cov[0][0] > 0);
});
test('covariance: fewer than 3 shared dates is an error', () => {
  const a = monthly([1, 2, 3, 4]);
  const b = monthly([1, 2, 3, 4]); b.returns.forEach(r => { r.date = r.date.replace('2026', '2024'); });
  assert.throws(() => V.covarianceMatrix([a, b]), /shared/);
});

test('portfolio from series equals the matching manual calculation', () => {
  const a = monthly([4, -2, 6, -4, 1, 3]);
  const b = monthly([1, 0, 2, -1, 0.5, 1]);
  const pv = V.portfolioVolatilityFromSeries([0.6, 0.4], [a, b]);
  const c = V.covarianceMatrix([a, b]);
  near(pv, V.portfolioVolatility([0.6, 0.4], c.cov), 1e-12);
  const corr = c.cov[0][1] / Math.sqrt(c.cov[0][0] * c.cov[1][1]);
  near(pv, V.portfolioVolatilityFromVols([0.6, 0.4], [Math.sqrt(c.cov[0][0]), Math.sqrt(c.cov[1][1])], corr), 1e-12);
});
