// Real Estate tab (owner: Fiona). Layout follows the team doc mockup.
(function () {
  function render(p) {
    const R = p.realEstate;
    const att = r => ({ value: r.ownership / 100 * r.value, debt: r.ownership / 100 * r.debt, noi: r.ownership / 100 * r.noi });
    const eq = r => r.ownership / 100 * (r.value - r.debt);
    const sum = f => R.reduce((s, r) => s + f(r), 0);
    const totalEq = sum(eq);
    const line = (label, val) => '<div class="line">' + label + ': <b>' + val + '</b></div>';

    const cols = (fn) => R.map(fn).join('');
    const table = '<table class="prop-table"><thead><tr><th></th>' + R.map((r, i) => '<th class="prop-col">Property ' + (i + 1) + '</th>').join('') + '</tr></thead><tbody>' +
      '<tr><td>Property type</td>' + cols(r => '<td>' + r.type + '</td>') + '</tr>' +
      '<tr><td>Location</td>' + cols(r => '<td>' + r.address.split(',')[0] + '</td>') + '</tr>' +
      '<tr><td>Market value</td>' + cols(r => '<td>' + Fmt.usd(r.value) + '</td>') + '</tr>' +
      '<tr><td>Ownership</td>' + cols(r => '<td>' + r.ownership + '%</td>') + '</tr>' +
      '<tr><td>Outstanding property debt</td>' + cols(r => '<td>' + Fmt.usd(r.debt) + '</td>') + '</tr>' +
      '<tr><td>Client net equity</td>' + cols(r => '<td>' + Fmt.usd(eq(r)) + '</td>') + '</tr>' +
      '<tr><td>Annual property NOI</td>' + cols(r => '<td>' + Fmt.usd(r.noi) + '</td>') + '</tr>' +
      '<tr><td>Cap rate</td>' + cols(r => '<td>' + r.capRate + '%</td>') + '</tr>' +
      '<tr><td>Occupancy</td>' + cols(r => r.occupancy < 80 ? '<td class="low-occ">' + r.occupancy + '% <span class="pill">Low</span></td>' : '<td>' + r.occupancy + '%</td>') + '</tr>' +
      '<tr><td>Valuation date</td>' + cols(r => '<td>' + r.valuationDate + (Calc.isStale(p, r) ? ' <span class="pill">stale</span>' : '') + '</td>') + '</tr>' +
      '<tr><td>Loan maturity</td>' + cols(r => '<td>' + r.loanMaturity + '</td>') + '</tr></tbody></table>';

    const types = {};
    R.forEach(r => { types[r.type] = (types[r.type] || 0) + eq(r); });
    const typeRows = Object.keys(types).sort((a, b) => types[b] - types[a]).map(t => {
      const pc = types[t] / totalEq * 100;
      return '<div class="alloc-row"><div class="nm">' + t + '</div><div class="track"><div class="fill" style="width:' + pc + '%"></div></div><div class="nums">' + Fmt.pct(pc) + '</div></div>';
    }).join('');

    const a = Calc.allocation(p).find(x => x.id === 'realEstate');
    const drift = (a.drift >= 0 ? '+' : '') + +a.drift.toFixed(1);
    const rec = a.drift > 0
      ? "Real estate is overweight relative to the client's target allocation. The advisor should evaluate underweight asset classes before increasing real estate exposure."
      : "Real estate is at or below the client's target allocation. The advisor can consider adding real estate exposure.";
    const kinds = Calc.alerts(p).map(x => x.kind);
    const alerts = [];
    if (a.drift > 0) alerts.push("Real estate allocation exceeds the client's target.");
    R.filter(r => r.occupancy < 80).forEach(r => alerts.push(r.address.split(',')[0] + ' ' + r.type.toLowerCase() + ' property has a low occupancy rate of ' + r.occupancy + '%.'));
    if (kinds.indexOf('loan-maturity') >= 0) alerts.push('Upcoming loan maturities may require additional liquidity.');
    if (kinds.indexOf('stale-appraisal') >= 0) alerts.push('Outdated property appraisals should be reviewed.');

    return '<h1>Real Estate</h1><p class="sub">Source: appraisals, rent rolls and mortgage statements, entered manually or uploaded.</p>' +
      '<div class="card"><div class="line">Client: <b>' + p.client.name + '</b></div>' +
      line('Total attributable property value', Fmt.usdShort(sum(r => att(r).value))) + line('Total attributable debt', Fmt.usdShort(sum(r => att(r).debt))) +
      line('Net real estate equity', Fmt.usdShort(totalEq)) + line('Annual attributable NOI', Fmt.usdShort(sum(r => att(r).noi))) + '</div>' +
      '<div class="card" style="margin-top:16px;overflow-x:auto"><h2>Holdings</h2>' + table + '</div>' +
      '<div class="grid two" style="margin-top:16px"><div class="card"><h2>Real Estate Allocation by Property Type</h2>' + typeRows + '</div>' +
      '<div class="card"><h2>Portfolio Allocation</h2>' + line('Total client portfolio', Fmt.usdShort(Calc.total(p))) + line('Current real estate allocation', Fmt.pct(a.current)) +
      line('Target real estate allocation', +a.target.toFixed(1) + '%') + line('Allocation drift', drift + ' percentage points') + '</div></div>' +
      '<div class="card" style="margin-top:16px"><div class="line"><b>Next Dollar Recommendation:</b> ' + rec + '</div></div>' +
      '<div class="card" style="margin-top:16px"><h2>Alerts</h2>' + alerts.map(t => '<div class="alert warn">' + t + '</div>').join('') + '</div>';
  }
  window.TABS = window.TABS || [];
  window.TABS.push({ id: 'realestate', label: 'Real Estate', render: render });
})();
