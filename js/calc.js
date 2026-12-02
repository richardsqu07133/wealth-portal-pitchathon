(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./fmt.js'));
  else root.Calc = factory(root.Fmt);
})(typeof self !== 'undefined' ? self : this, function (Fmt) {
  const IDS = ['equities', 'bonds', 'realEstate', 'pevc', 'cash'];
  const LABELS = { equities: 'Equities', bonds: 'Bonds', realEstate: 'Real Estate', pevc: 'Private Investments', cash: 'Cash' };
  const ILLIQUID = { realEstate: true, pevc: true };

  const day = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const addDays = (ms, n) => ms + n * 86400000;
  const addMonths = (ms, n) => { const d = new Date(ms); d.setUTCMonth(d.getUTCMonth() + n); return d.getTime(); };

  const equityValue = h => h.shares * h.price;

  function classValue(p, id) {
    switch (id) {
      case 'equities': return p.equities.holdings.reduce((s, h) => s + equityValue(h), 0);
      case 'bonds': return p.bonds.reduce((s, b) => s + b.par * b.price / 100, 0);
      case 'realEstate': return p.realEstate.reduce((s, r) => s + r.ownership / 100 * (r.value - r.debt), 0);
      case 'pevc': return p.pevc.funds.reduce((s, f) => s + f.nav, 0);
      case 'cash': return p.cash;
    }
    throw new Error('unknown class ' + id);
  }

  function total(p) { return IDS.reduce((s, id) => s + classValue(p, id), 0); }

  function allocation(p) {
    const t = total(p);
    return IDS.map(id => {
      const value = classValue(p, id);
      const current = value / t * 100;
      return { id: id, label: LABELS[id], value: value, current: current, target: p.targets[id], drift: current - p.targets[id] };
    });
  }

  function callsIn(p, days) {
    const start = day(p.asOf), end = addDays(start, days);
    return p.pevc.calls.filter(c => { const d = day(c.due); return d >= start && d <= end; });
  }
  function callsDue(p, days) {
    return callsIn(p, days === undefined ? 90 : days).reduce((s, c) => s + c.amount, 0);
  }

  function afterMix(p, add, extraCash) {
    const t = total(p) + extraCash.total;
    return IDS.map(id => {
      const v = classValue(p, id) + (add[id] || 0) + (id === 'cash' ? extraCash.cash : 0);
      return { id: id, current: v / t * 100 };
    });
  }

  function nextDollar(p, amount) {
    amount = typeof amount === 'number' && isFinite(amount) ? Math.round(amount) : 0;
    if (amount <= 0) {
      return { reserved: 0, splits: [], unallocated: 0, after: afterMix(p, {}, { total: 0, cash: 0 }) };
    }
    const reserved = Math.min(amount, callsDue(p, 90));
    const remaining = amount - reserved;
    const newTotal = total(p) + amount;
    const gaps = IDS.filter(id => id !== 'cash')
      .map(id => ({ id: id, gap: p.targets[id] / 100 * newTotal - classValue(p, id) }))
      .filter(g => g.gap > 0);
    const totalGap = gaps.reduce((s, g) => s + g.gap, 0);
    let splits = [];
    if (remaining > 0 && totalGap > 0) {
      const A = Math.min(remaining, Math.floor(totalGap));
      const raw = gaps.map(g => ({ id: g.id, v: A * g.gap / totalGap }));
      splits = raw.map(r => ({ id: r.id, amount: Math.floor(r.v), frac: r.v - Math.floor(r.v) }));
      let left = A - splits.reduce((s, x) => s + x.amount, 0);
      splits.slice().sort((a, b) => b.frac - a.frac).forEach(x => { if (left > 0) { x.amount += 1; left -= 1; } });
      splits = splits.filter(x => x.amount > 0).map(x => ({ id: x.id, amount: x.amount, note: ILLIQUID[x.id] ? 'needs a deal' : 'buy' }));
    }
    const allocated = splits.reduce((s, x) => s + x.amount, 0);
    const unallocated = remaining - allocated;
    const add = {};
    splits.forEach(s => { add[s.id] = s.amount; });
    return { reserved: reserved, splits: splits, unallocated: unallocated, after: afterMix(p, add, { total: amount, cash: reserved + unallocated }) };
  }

  function isStale(p, r) { return day(r.valuationDate) < addMonths(day(p.asOf), -12); }

  function alerts(p) {
    const out = [];
    const t = total(p);
    allocation(p).forEach(a => {
      if (a.id !== 'cash' && Math.abs(a.drift) >= 5) {
        out.push({ kind: 'drift', severity: 'warn', text: a.label + ' is ' + Math.abs(a.drift).toFixed(1) + ' pts ' + (a.drift > 0 ? 'over' : 'under') + ' target (' + Fmt.pct(a.current) + ' vs ' + Fmt.pct(a.target) + ')' });
      }
    });
    const eq = classValue(p, 'equities');
    p.equities.holdings.forEach(h => {
      const share = equityValue(h) / eq * 100;
      if (share > 15) out.push({ kind: 'concentration', severity: 'warn', text: h.ticker + ' is ' + Math.round(share) + '% of equity' });
    });
    p.realEstate.forEach(r => {
      if (r.occupancy < 80) out.push({ kind: 'occupancy', severity: 'warn', text: r.address + ' ' + r.type.toLowerCase() + ' occupancy is ' + r.occupancy + '%' });
    });
    const asOf = day(p.asOf);
    p.realEstate.forEach(r => {
      if (isStale(p, r)) out.push({ kind: 'stale-appraisal', severity: 'info', text: r.address + ' appraisal is out of date (last valued ' + r.valuationDate + ')' });
      const m = day(r.loanMaturity);
      if (m >= asOf && m <= addMonths(asOf, 12)) out.push({ kind: 'loan-maturity', severity: 'warn', text: r.address + ' loan matures ' + r.loanMaturity + '; may need liquidity or a refinance' });
    });
    callsIn(p, 90).forEach(c => {
      const f = p.pevc.funds.find(x => x.id === c.fundId);
      out.push({ kind: 'capital-call', severity: 'warn', text: 'Capital call ' + Fmt.usd(c.amount) + ' due ' + c.due + (f ? ' (' + f.name + ')' : '') });
    });
    const due90 = callsDue(p, 90);
    if (due90 > p.cash) out.push({ kind: 'liquidity', severity: 'warn', text: 'Cash is short for upcoming capital calls: ' + Fmt.usd(due90) + ' due within 90 days vs ' + Fmt.usd(p.cash) + ' cash (shortfall ' + Fmt.usd(due90 - p.cash) + ')' });
    const losers = p.equities.holdings.filter(h => h.cost > equityValue(h));
    if (losers.length) out.push({ kind: 'tax-loss', severity: 'info', text: losers.length + ' positions have losses to harvest (' + losers.map(h => h.ticker).join(', ') + ')' });
    return out;
  }

  return { IDS: IDS, LABELS: LABELS, classValue: classValue, total: total, allocation: allocation, callsDue: callsDue, callsIn: callsIn, isStale: isStale, nextDollar: nextDollar, alerts: alerts };
});
