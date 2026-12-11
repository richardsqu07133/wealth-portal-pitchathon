// Volatility calculator (pure). Asset volatility for stocks, bonds and real estate, plus portfolio volatility.
// Returns and weights are decimals here (0.04 = 4%, weights sum to 1). Note: proposal.js uses percent units.
// A series looks like { freq: 'monthly', returns: [{ date: '2026-01-31', value: 0.04 }, ...] }.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Volatility = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const PERIODS = { daily: 252, monthly: 12, quarterly: 4 };
  const RANK = { daily: 0, monthly: 1, quarterly: 2 }; // higher rank = less frequent
  const MIN_RETURNS = 3;
  const WEIGHT_TOLERANCE = 1e-6;

  function periodsPerYear(freq) {
    if (!Object.prototype.hasOwnProperty.call(PERIODS, freq)) throw new Error('Unknown frequency "' + freq + '". Use daily, monthly or quarterly.');
    return PERIODS[freq];
  }

  const isNumber = v => typeof v === 'number' && isFinite(v);

  // Checks a series and returns its returns sorted by date. Never fills gaps.
  function checked(series, label) {
    label = label || 'Series';
    if (!series || !Array.isArray(series.returns)) throw new Error(label + ' needs a list of returns.');
    periodsPerYear(series.freq);
    const seen = {};
    const list = series.returns.map((r, i) => {
      if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(String(r.date))) throw new Error(label + ': return ' + (i + 1) + ' has a bad date (use YYYY-MM-DD).');
      if (r.value === null || r.value === undefined || r.value === '') throw new Error(label + ': return ' + (i + 1) + ' is missing.');
      if (!isNumber(r.value)) throw new Error(label + ': return ' + (i + 1) + ' is not a number.');
      if (seen[r.date]) throw new Error(label + ': duplicate date ' + r.date + '.');
      seen[r.date] = true;
      return { date: r.date, value: r.value };
    });
    if (list.length < MIN_RETURNS) throw new Error(label + ' needs at least ' + MIN_RETURNS + ' returns.');
    list.sort((a, b) => (a.date < b.date ? -1 : 1));
    return list;
  }

  function mean(xs) { return xs.reduce((s, x) => s + x, 0) / xs.length; }

  // Sample standard deviation (divides by n-1).
  function stdev(xs) {
    const m = mean(xs);
    return Math.sqrt(xs.reduce((s, x) => s + (x - m) * (x - m), 0) / (xs.length - 1));
  }

  // 1. Asset volatility = stdev(returns) * sqrt(periods per year). Used for stocks and for bonds with enough price data.
  function assetVolatility(series) {
    const list = checked(series);
    return stdev(list.map(r => r.value)) * Math.sqrt(periodsPerYear(series.freq));
  }

  // 2. Bonds with too little price data: modified duration * annualized yield volatility (decimal, 0.008 = 0.8 points).
  function bondVolatility(opts) {
    if (!opts || !isNumber(opts.modifiedDuration) || opts.modifiedDuration < 0) throw new Error('Modified duration must be a number of 0 or more.');
    if (!isNumber(opts.yieldVolatility) || opts.yieldVolatility < 0) throw new Error('Annual yield volatility must be a number of 0 or more.');
    return opts.modifiedDuration * opts.yieldVolatility;
  }

  // Lag-1 autocorrelation: how much each return resembles the one before it.
  function autocorrelation(xs) {
    const m = mean(xs);
    let num = 0, den = 0;
    for (let i = 0; i < xs.length; i++) {
      den += (xs[i] - m) * (xs[i] - m);
      if (i > 0) num += (xs[i] - m) * (xs[i - 1] - m);
    }
    return den === 0 ? 0 : num / den;
  }

  // 3. Appraisal values are smoothed, so remove the smoothing: r_true[t] = (r[t] - a * r[t-1]) / (1 - a).
  function unsmooth(values) {
    const a = autocorrelation(values);
    if (a >= 1) throw new Error('Cannot unsmooth: autocorrelation is ' + a.toFixed(3) + ' (1 or more).');
    if (a <= 0) return { autocorrelation: a, applied: false, returns: values.slice() };
    const out = [];
    for (let t = 1; t < values.length; t++) out.push((values[t] - a * values[t - 1]) / (1 - a));
    return { autocorrelation: a, applied: true, returns: out };
  }

  // Reports both numbers so the advisor can see the effect of unsmoothing.
  function realEstateVolatility(series) {
    const values = checked(series, 'Real estate series').map(r => r.value);
    const ppy = Math.sqrt(periodsPerYear(series.freq));
    const u = unsmooth(values);
    if (u.returns.length < MIN_RETURNS) throw new Error('Real estate series needs at least ' + (MIN_RETURNS + 1) + ' returns to unsmooth.');
    return {
      rawVolatility: stdev(values) * ppy,
      unsmoothedVolatility: stdev(u.returns) * ppy,
      autocorrelation: u.autocorrelation,
      unsmoothingApplied: u.applied
    };
  }

  // Period label used to match dates across series: the date (daily), 'YYYY-MM' (monthly) or 'YYYY-Qn' (quarterly).
  function periodKey(date, freq) {
    if (freq === 'daily') return date;
    const month = +date.slice(5, 7);
    return freq === 'monthly' ? date.slice(0, 7) : date.slice(0, 4) + '-Q' + (Math.floor((month - 1) / 3) + 1);
  }

  // Compounds returns into a less frequent series: (1+r1)(1+r2)... - 1.
  // Monthly to quarterly needs all 3 months; incomplete quarters are dropped, never filled with zeros.
  // Daily series are compounded over the days present (the calendar of trading days is not known here).
  function compound(series, freq) {
    const list = checked(series);
    periodsPerYear(freq);
    if (RANK[freq] < RANK[series.freq]) throw new Error('Cannot compound to a higher frequency (' + series.freq + ' to ' + freq + '); use a lower frequency.');
    const groups = [], index = {};
    list.forEach(r => {
      const key = periodKey(r.date, freq);
      if (!(key in index)) { index[key] = groups.length; groups.push({ date: key, growth: 1, count: 0, months: {} }); }
      const g = groups[index[key]];
      g.growth *= 1 + r.value; g.count++; g.months[r.date.slice(0, 7)] = true;
    });
    const complete = g => !(series.freq === 'monthly' && freq === 'quarterly') || Object.keys(g.months).length === 3;
    return { freq: freq, returns: groups.filter(complete).map(g => ({ date: g.date, value: g.growth - 1 })) };
  }

  function lowestFrequency(seriesList) {
    return seriesList.map(s => s.freq).reduce((a, b) => (RANK[b] > RANK[a] ? b : a));
  }

  // 4. Compound everything to the lowest shared frequency, then keep only the dates all series have.
  function align(seriesList) {
    if (!Array.isArray(seriesList) || seriesList.length === 0) throw new Error('Needs at least one series.');
    seriesList.forEach((s, i) => checked(s, 'Series ' + (i + 1)));
    const freq = lowestFrequency(seriesList);
    const maps = seriesList.map(s => {
      const m = {};
      compound(s, freq).returns.forEach(r => { m[r.date] = r.value; });
      return m;
    });
    const keys = Object.keys(maps[0]).filter(k => maps.every(m => k in m)).sort();
    if (keys.length < MIN_RETURNS) throw new Error('Series share only ' + keys.length + ' dates; need at least ' + MIN_RETURNS + ' shared dates.');
    return { freq: freq, keys: keys, columns: maps.map(m => keys.map(k => m[k])) };
  }

  // Annualized sample covariance matrix of the aligned series.
  function covarianceMatrix(seriesList) {
    const a = align(seriesList), n = a.keys.length, ppy = periodsPerYear(a.freq);
    const means = a.columns.map(mean);
    const cov = a.columns.map((x, i) => a.columns.map((y, j) => {
      let s = 0;
      for (let t = 0; t < n; t++) s += (x[t] - means[i]) * (y[t] - means[j]);
      return (s / (n - 1)) * ppy;
    }));
    return { freq: a.freq, keys: a.keys, cov: cov };
  }

  function checkWeights(weights) {
    if (!Array.isArray(weights) || weights.length === 0 || !weights.every(isNumber)) throw new Error('Portfolio weights must be a list of numbers.');
    const sum = weights.reduce((s, w) => s + w, 0);
    if (Math.abs(sum - 1) > WEIGHT_TOLERANCE) throw new Error('Portfolio weights must sum to 1 (they sum to ' + sum + ').');
  }

  // Portfolio volatility = sqrt(w' * Cov * w).
  function portfolioVolatility(weights, cov) {
    checkWeights(weights);
    if (!Array.isArray(cov) || cov.length !== weights.length) throw new Error('Needs one weight per asset.');
    let v = 0;
    for (let i = 0; i < weights.length; i++) for (let j = 0; j < weights.length; j++) v += weights[i] * weights[j] * cov[i][j];
    return Math.sqrt(Math.max(0, v));
  }

  // Same result from each asset's volatility and a correlation (one number for every pair, or a full matrix).
  function portfolioVolatilityFromVols(weights, vols, correlation) {
    checkWeights(weights);
    if (!Array.isArray(vols) || vols.length !== weights.length || !vols.every(isNumber)) throw new Error('Needs one volatility per asset.');
    const corr = (i, j) => {
      if (i === j) return 1;
      const c = Array.isArray(correlation) ? correlation[i][j] : correlation;
      if (!isNumber(c) || c < -1 || c > 1) throw new Error('Correlation must be a number from -1 to +1.');
      return c;
    };
    return portfolioVolatility(weights, vols.map((vi, i) => vols.map((vj, j) => vi * vj * corr(i, j))));
  }

  function portfolioVolatilityFromSeries(weights, seriesList) {
    return portfolioVolatility(weights, covarianceMatrix(seriesList).cov);
  }

  return {
    periodsPerYear: periodsPerYear, stdev: stdev, assetVolatility: assetVolatility, bondVolatility: bondVolatility,
    unsmooth: unsmooth, realEstateVolatility: realEstateVolatility, compound: compound, align: align,
    covarianceMatrix: covarianceMatrix, portfolioVolatility: portfolioVolatility,
    portfolioVolatilityFromVols: portfolioVolatilityFromVols, portfolioVolatilityFromSeries: portfolioVolatilityFromSeries
  };
});
