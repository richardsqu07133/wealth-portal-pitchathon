// Equities tab (owner: Richards). Layout follows the team doc mockup.
(function () {
  const sgn = n => (n >= 0 ? '+' : '') + +n.toFixed(1) + '%';
  const shortDate = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

  function render(p) {
    const E = p.equities, hs = E.holdings, total = hs.reduce((s, h) => s + h.shares * h.price, 0);
    const cost = hs.reduce((s, h) => s + h.cost, 0);
    const gl = n => '<span class="' + (n < 0 ? 'neg-text' : 'pos-text') + '">' + (n < 0 ? '-' : '+') + Fmt.usd(Math.abs(n)) + '</span>';
    const rows = hs.map(h => {
      const v = h.shares * h.price;
      return '<tr class="holding"><td>' + h.ticker + ' <span class="note">' + h.name + '</span></td><td>' + h.shares.toLocaleString('en-US') + '</td><td>' + Fmt.usd(h.cost) +
        '</td><td>' + Fmt.usd(h.price) + '</td><td>' + Fmt.usd(v) + '</td><td>' + gl(v - h.cost) + '</td><td>' + Fmt.pct(v / total * 100) + '</td></tr>';
    }).join('');
    const sectors = {};
    hs.forEach(h => { sectors[h.sector] = (sectors[h.sector] || 0) + h.shares * h.price; });
    const sectorRows = Object.keys(sectors).sort((a, b) => sectors[b] - sectors[a]).map(s => {
      const pc = sectors[s] / total * 100, t = E.sectorTargets[s];
      return '<div class="alloc-row"><div class="nm">' + s + '</div><div class="track"><div class="fill' + (t && pc > t ? ' over' : '') + '" style="width:' + Math.min(100, pc / 40 * 100) + '%"></div></div>' +
        '<div class="nums">' + Math.round(pc) + '%' + (t ? ' <span class="val">(target ' + t + '%)</span>' : '') + '</div></div>';
    }).join('');
    const perf = Object.keys(E.performance).map(k => '<tr><td>' + k + '</td><td>Portfolio ' + sgn(E.performance[k].portfolio) + '</td><td>S&amp;P ' + sgn(E.performance[k].sp500) + '</td></tr>').join('');
    const tech = sectors.Technology / total * 100, nd = E.nextDollar;
    const next = tech > E.sectorTargets.Technology
      ? '<div class="card" style="margin-top:16px"><div class="line"><b>Next dollar:</b> Technology is overweight (' + Math.round(tech) + '% vs ' + E.sectorTargets.Technology + '% target). Add ' + Fmt.usdShort(nd.amount) + ' to ' + nd.to.join(' and ') + '.</div></div>' : '';
    const notes = Calc.alerts(p).filter(a => a.kind === 'concentration' || a.kind === 'tax-loss').map(a => '<div class="alert ' + a.severity + '">' + a.text + '</div>');
    hs.filter(h => h.nextEarnings).forEach(h => notes.push('<div class="alert info">' + h.ticker + ' earnings ' + shortDate(h.nextEarnings) + '</div>'));
    const day = (E.dayChangePct >= 0 ? '+' : '') + E.dayChangePct + '%';
    return '<h1>Equities</h1><p class="sub">Holdings from the custodian export; prices and daily change from a market data API in a later phase.</p>' +
      '<div class="strip"><span>Client: <b>' + p.client.name + '</b></span><span>Equity value: <b>' + Fmt.usdShort(total) + '</b></span><span>Day: <b>' + day + '</b></span><span>Cash: <b>' + Fmt.usdShort(p.cash) + '</b></span><span>Unrealized: ' + gl(total - cost) + '</span></div>' +
      '<div class="card" style="overflow-x:auto"><table><thead><tr><th>Ticker</th><th>Shares</th><th>Cost</th><th>Price</th><th>Value</th><th>Gain/Loss</th><th>% of equity</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="grid two" style="margin-top:16px"><div class="card"><h2>Sector mix</h2>' + sectorRows + '</div><div class="card"><h2>Performance vs S&amp;P 500</h2><table>' + perf + '</table></div></div>' +
      next + '<div class="card" style="margin-top:16px"><h2>Alerts</h2>' + notes.join('') + '</div>' + filings(p);
  }
  // Notes added by approved SEC filings (10-Q or 10-K). They never change holdings.
  function filings(p) {
    if (!p.filings || !p.filings.length) return '';
    const m = n => n === undefined ? '-' : Fmt.usdShort(n);
    const held = t => p.equities.holdings.some(h => h.ticker.toLowerCase() === t.toLowerCase());
    return '<div class="card" style="margin-top:16px;overflow-x:auto"><h2>Recent filings</h2><table><thead><tr><th>Ticker</th><th>Form</th><th>Period ends</th><th>Revenue</th><th>Net income</th><th>Diluted EPS</th><th>Held?</th></tr></thead><tbody>' +
      p.filings.map(f => '<tr><td>' + f.ticker.toUpperCase() + '</td><td>' + f.form + '</td><td>' + f.periodEnd + '</td><td>' + m(f.revenue) + '</td><td>' + m(f.netIncome) + '</td><td>' + (f.epsDiluted === undefined ? '-' : '$' + f.epsDiluted.toFixed(2)) + '</td><td>' + (held(f.ticker) ? 'Yes' : 'No') + '</td></tr>').join('') +
      '</tbody></table></div>';
  }
  window.TABS = window.TABS || [];
  window.TABS.push({ id: 'equities', label: 'Equities', render: render });
})();
