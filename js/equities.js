// Equities tab (owner: Richards)
(function () {
  const SECTOR_TARGETS = { Technology: 30 }; // illustrative, from the team doc

  function render(p) {
    const hs = p.equities.holdings, total = hs.reduce((s, h) => s + h.shares * h.price, 0);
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
      const pc = sectors[s] / total * 100, t = SECTOR_TARGETS[s];
      return '<div class="alloc-row"><div class="nm">' + s + '</div><div class="track"><div class="fill' + (t && pc > t ? ' over' : '') + '" style="width:' + Math.min(100, pc / 40 * 100) + '%"></div></div>' +
        '<div class="nums">' + Math.round(pc) + '%' + (t ? ' <span class="val">(target ' + t + '%)</span>' : '') + '</div></div>';
    }).join('');
    const notes = Calc.alerts(p).filter(a => a.kind === 'concentration' || a.kind === 'tax-loss').map(a => '<div class="alert ' + a.severity + '">' + a.text + '</div>');
    hs.filter(h => h.nextEarnings).forEach(h => notes.push('<div class="alert info">' + h.ticker + ' earnings ' + h.nextEarnings + '</div>'));
    const tech = sectors.Technology / total * 100;
    const hint = tech > SECTOR_TARGETS.Technology ? '<p class="msg">Next dollar: Technology is over target, so direct new equity dollars to Health Care and Industrials.</p>' : '';
    return '<h1>Equities</h1><p class="sub">Source: custodian export for holdings; prices from a market data API in a later phase.</p>' +
      '<div class="kpis"><div class="kpi"><div class="v">' + Fmt.usdShort(total) + '</div><div class="l">Equity value</div></div>' +
      '<div class="kpi"><div class="v">' + Fmt.usd(p.cash) + '</div><div class="l">Cash</div></div>' +
      '<div class="kpi"><div class="v">' + gl(total - cost) + '</div><div class="l">Unrealized gain/loss</div></div></div>' +
      '<div class="card"><table><thead><tr><th>Ticker</th><th>Shares</th><th>Cost</th><th>Price</th><th>Value</th><th>Gain/Loss</th><th>% of equity</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="grid two" style="margin-top:16px"><div class="card"><h2>Sector mix</h2>' + sectorRows + hint + '</div><div class="card"><h2>Notes</h2>' + notes.join('') + '</div></div>';
  }
  window.TABS = window.TABS || [];
  window.TABS.push({ id: 'equities', label: 'Equities', render: render });
})();
