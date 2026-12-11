// Proposal math (pure). Builds a proposed mix, the dollar plan, risk/return figures and plain-language reasons.
// All return and risk numbers come from assumptions.js and are illustrative.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./fmt.js'), require('./calc.js'), require('./assumptions.js'));
  else root.Proposal = factory(root.Fmt, root.Calc, root.ASSUMPTIONS);
})(typeof self !== 'undefined' ? self : this, function (Fmt, Calc, ASSUMPTIONS) {
  const IDS = Calc.IDS;

  function start(p) { return Object.assign({}, p.targets); }

  function validate(proposed) {
    let total = 0;
    for (const id of IDS) {
      const v = proposed[id];
      if (typeof v !== 'number' || !isFinite(v)) return { total: NaN, remaining: NaN, ok: false, error: 'Enter a number for ' + Calc.LABELS[id] + '.' };
      if (v < 0) return { total: NaN, remaining: NaN, ok: false, error: Calc.LABELS[id] + ' cannot be below 0%.' };
      total += v;
    }
    total = Math.round(total * 1e6) / 1e6;
    const remaining = Math.round((100 - total) * 1e6) / 1e6;
    return { total: total, remaining: remaining, ok: Math.abs(remaining) < 0.005 };
  }

  function plan(p, proposed, newMoney, A) {
    A = A || ASSUMPTIONS;
    const total = Calc.total(p);
    const N = typeof newMoney === 'number' && isFinite(newMoney) && newMoney > 0 ? newMoney : 0;
    const newTotal = total + N;
    const rows = IDS.map(id => {
      const value = Calc.classValue(p, id), proposedPct = Number(proposed[id]) || 0;
      return { id: id, label: Calc.LABELS[id], illiquid: A.classes[id].illiquid, value: value, currentPct: value / total * 100,
        proposedPct: proposedPct, goalValue: proposedPct / 100 * newTotal, change: 0, now: 0, later: 0, afterNowPct: 0 };
    });
    rows.forEach(r => { r.change = r.goalValue - r.value; });
    let money = N;
    // 1. New money goes first to hard-to-sell classes that need to grow.
    rows.filter(r => r.illiquid && r.change > 0).forEach(r => { const x = Math.min(r.change, money); r.now = x; money -= x; });
    // 2. Easy-to-sell classes above their goal can be trimmed today; easy-to-sell classes below their goal can be topped up.
    const liquid = rows.filter(r => !r.illiquid);
    const sells = liquid.filter(r => r.change < 0);
    sells.forEach(r => { r.now = r.change; });
    let pool = money + sells.reduce((s, r) => s - r.change, 0);
    const buys = liquid.filter(r => r.change > 0), gap = buys.reduce((s, r) => s + r.change, 0);
    if (gap > 0) { const used = Math.min(pool, gap); buys.forEach(r => { r.now = r.change * used / gap; }); pool -= used; }
    // 3. Anything left over waits in cash.
    rows.find(r => r.id === 'cash').now += pool;
    rows.forEach(r => { r.later = r.change - r.now; r.afterNowPct = (r.value + r.now) / newTotal * 100; });
    return { total: total, newMoney: N, newTotal: newTotal, rows: rows };
  }

  function corr(A, a, b) {
    if (a === b) return 1;
    return (A.correlation[a] && A.correlation[a][b] !== undefined) ? A.correlation[a][b] : A.correlation[b][a];
  }

  function metrics(weightsPct, A) {
    A = A || ASSUMPTIONS;
    const w = {}; IDS.forEach(id => { w[id] = (Number(weightsPct[id]) || 0) / 100; });
    let ret = 0, yld = 0, dd = 0, hard = 0, variance = 0;
    IDS.forEach(i => {
      const c = A.classes[i];
      ret += w[i] * c.expectedReturn; yld += w[i] * c.yield; dd += w[i] * c.maxDrawdown;
      if (c.illiquid) hard += w[i];
      IDS.forEach(j => { variance += w[i] * w[j] * c.volatility * A.classes[j].volatility * corr(A, i, j); });
    });
    return { expectedReturn: ret, volatility: Math.sqrt(variance), yield: yld, maxDrawdown: dd, hardToSellShare: hard * 100 };
  }

  const pts = n => Math.abs(n).toFixed(1);
  const TEXT = {
    equities: {
      up: r => 'Equities are ' + Fmt.pct(r.currentPct) + ' of the portfolio, ' + pts(r.proposedPct - r.currentPct) + ' points below the ' + Fmt.pct(r.proposedPct) + ' proposed. More equities give the portfolio more room to grow over time, with bigger ups and downs along the way.',
      down: r => 'Equities are ' + Fmt.pct(r.currentPct) + ' of the portfolio, ' + pts(r.proposedPct - r.currentPct) + ' points above the ' + Fmt.pct(r.proposedPct) + ' proposed. Trimming them lowers how far the portfolio could fall in a bad market.'
    },
    bonds: {
      up: r => 'Bonds are ' + Fmt.pct(r.currentPct) + ' of the portfolio, ' + pts(r.proposedPct - r.currentPct) + ' points below the ' + Fmt.pct(r.proposedPct) + ' proposed. Adding bonds brings steadier interest income and cushions the ups and downs.',
      down: r => 'Bonds are ' + Fmt.pct(r.currentPct) + ' of the portfolio, ' + pts(r.proposedPct - r.currentPct) + ' points above the ' + Fmt.pct(r.proposedPct) + ' proposed. Trimming them makes room for investments with more growth.'
    },
    realEstate: {
      up: r => 'Real estate is ' + Fmt.pct(r.currentPct) + ' of the portfolio, ' + pts(r.proposedPct - r.currentPct) + ' points below the ' + Fmt.pct(r.proposedPct) + ' proposed. It adds rental income but is hard to sell quickly, so we add gradually, using new money first.',
      down: r => 'Real estate is ' + Fmt.pct(r.currentPct) + ' of the portfolio, ' + pts(r.proposedPct - r.currentPct) + ' points above the ' + Fmt.pct(r.proposedPct) + ' proposed. It is hard to sell quickly, so its share comes down gradually (for example, by selling one property over time), and no new money goes into it.'
    },
    pevc: {
      up: r => 'Private investments are ' + Fmt.pct(r.currentPct) + ' of the portfolio, ' + pts(r.proposedPct - r.currentPct) + ' points below the ' + Fmt.pct(r.proposedPct) + ' proposed. They can grow faster but are locked up for years, so we add gradually as funds ask for money, using new money first.',
      down: r => 'Private investments are ' + Fmt.pct(r.currentPct) + ' of the portfolio, ' + pts(r.proposedPct - r.currentPct) + ' points above the ' + Fmt.pct(r.proposedPct) + ' proposed. They are hard to sell quickly, so the share comes down gradually as funds return money, not by selling early.'
    },
    cash: {
      up: r => 'Cash is ' + Fmt.pct(r.currentPct) + ' of the portfolio, ' + pts(r.proposedPct - r.currentPct) + ' points below the ' + Fmt.pct(r.proposedPct) + ' proposed. More cash covers upcoming capital calls and keeps flexibility.',
      down: r => 'Cash is ' + Fmt.pct(r.currentPct) + ' of the portfolio, ' + pts(r.proposedPct - r.currentPct) + ' points above the ' + Fmt.pct(r.proposedPct) + ' proposed. Putting idle cash to work helps it earn more.'
    }
  };

  function reasons(p, pl) {
    return pl.rows.filter(r => Math.abs(r.proposedPct - r.currentPct) >= 0.5).map(r => {
      const up = r.proposedPct > r.currentPct;
      const when = Math.abs(r.now) > 0.5 && Math.abs(r.later) > 0.5 ? 'Now and later' : Math.abs(r.now) > 0.5 ? 'Now' : r.illiquid ? 'Gradual' : 'Later';
      return { id: r.id, label: r.label, change: r.change, when: when, text: TEXT[r.id][up ? 'up' : 'down'](r) };
    });
  }

  return { start: start, validate: validate, plan: plan, metrics: metrics, reasons: reasons };
});
