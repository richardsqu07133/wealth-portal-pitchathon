// Real Estate tab (owner: Fiona)
(function () {
  function render(p) {
    const att = r => ({ value: r.ownership / 100 * r.value, debt: r.ownership / 100 * r.debt, noi: r.ownership / 100 * r.noi });
    const eq = r => r.ownership / 100 * (r.value - r.debt);
    const sum = f => p.realEstate.reduce((s, r) => s + f(r), 0);
    const totalEq = sum(eq);
    const rows = p.realEstate.map(r => {
      const a = att(r), low = r.occupancy < 80, stale = Calc.isStale(p, r);
      return '<tr class="property' + (low ? ' low-occ' : '') + '"><td>' + r.address + ' <span class="note">' + r.type + '</span></td><td>' + r.ownership + '%</td><td>' + Fmt.usd(a.value) + '</td><td>' + Fmt.usd(a.debt) +
        '</td><td>' + Fmt.usd(eq(r)) + '</td><td>' + Fmt.usd(a.noi) + '</td><td>' + r.capRate + '%</td><td>' + r.occupancy + '%' + (low ? ' <span class="pill">Low occupancy</span>' : '') +
        '</td><td>' + r.valuationDate + (stale ? ' <span class="pill">stale</span>' : '') + '</td><td>' + r.loanMaturity + '</td></tr>';
    }).join('');
    const types = {};
    p.realEstate.forEach(r => { types[r.type] = (types[r.type] || 0) + eq(r); });
    const typeRows = Object.keys(types).sort((a, b) => types[b] - types[a]).map(t => {
      const pc = types[t] / totalEq * 100;
      return '<div class="alloc-row"><div class="nm">' + t + '</div><div class="track"><div class="fill" style="width:' + pc + '%"></div></div><div class="nums">' + Fmt.pct(pc) + '</div></div>';
    }).join('');
    const a = Calc.allocation(p).find(x => x.id === 'realEstate');
    const notes = Calc.alerts(p).filter(x => ['occupancy', 'stale-appraisal', 'loan-maturity'].indexOf(x.kind) >= 0).map(x => '<div class="alert ' + x.severity + '">' + x.text + '</div>');
    if (a.drift > 0) notes.unshift('<div class="alert warn">Real estate is ' + a.drift.toFixed(1) + ' pts over target (' + Fmt.pct(a.current) + ' vs ' + Fmt.pct(a.target) + '). Evaluate underweight classes before adding real estate.</div>');
    return '<h1>Real Estate</h1><p class="sub">Source: appraisals, rent rolls and mortgage statements, entered manually or uploaded. Values are the client\'s ownership share.</p>' +
      '<div class="kpis"><div class="kpi"><div class="v">' + Fmt.usd(sum(r => att(r).value)) + '</div><div class="l">Attributable property value</div></div>' +
      '<div class="kpi"><div class="v">' + Fmt.usd(sum(r => att(r).debt)) + '</div><div class="l">Attributable debt</div></div>' +
      '<div class="kpi"><div class="v">' + Fmt.usd(totalEq) + '</div><div class="l">Net real estate equity</div></div>' +
      '<div class="kpi"><div class="v">' + Fmt.usd(sum(r => att(r).noi)) + '</div><div class="l">Annual attributable NOI</div></div></div>' +
      '<div class="card" style="overflow-x:auto"><table><thead><tr><th>Property</th><th>Own.</th><th>Value</th><th>Debt</th><th>Net equity</th><th>NOI</th><th>Cap rate</th><th>Occupancy</th><th>Valued</th><th>Loan due</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="grid two" style="margin-top:16px"><div class="card"><h2>Allocation by property type (net equity)</h2>' + typeRows + '</div><div class="card"><h2>Alerts</h2>' + notes.join('') + '</div></div>' +
      '<div class="card" style="margin-top:16px"><dl class="key"><dt>NOI (net operating income)</dt><dd>Rent and other income minus operating costs, before loan payments.</dd><dt>Cap rate</dt><dd>NOI divided by the property value. A rough yield.</dd><dt>Net equity</dt><dd>The client\'s share of value minus their share of the debt.</dd></dl></div>';
  }
  window.TABS = window.TABS || [];
  window.TABS.push({ id: 'realestate', label: 'Real Estate', render: render });
})();
