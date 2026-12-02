// Private Investments tab (PE/VC funds) (owner: Ishika)
(function () {
  function render(p) {
    const funds = p.pevc.funds, name = id => (funds.find(f => f.id === id) || { name: id }).name;
    const x = n => n.toFixed(2) + 'x';
    const nav = funds.reduce((s, f) => s + f.nav, 0);
    const unfunded = funds.reduce((s, f) => s + f.commitment - f.called, 0);
    const rows = funds.map(f => '<tr class="fund"><td>' + f.name + ' <span class="note">' + f.strategy + ' · ' + f.vintage + '</span></td><td>' + Fmt.usd(f.commitment) + '</td><td>' + Fmt.usd(f.called) +
      '</td><td>' + Fmt.usd(f.commitment - f.called) + '</td><td>' + Fmt.usd(f.nav) + '</td><td>' + x(f.distributions / f.called) + '</td><td>' + x((f.distributions + f.nav) / f.called) + '</td></tr>').join('');
    const calls = Calc.callsIn(p, 365).slice().sort((a, b) => a.due < b.due ? -1 : 1);
    const callRows = calls.map(c => '<div class="alert warn call-row"><strong>' + Fmt.usd(c.amount) + '</strong> due ' + c.due + ' <span class="note">' + name(c.fundId) + '</span></div>').join('') || '<p class="msg">No calls expected.</p>';
    const due90 = Calc.callsDue(p, 90);
    const cover = p.cash >= due90
      ? '<div class="alert info">Cash covers the next 90 days of calls (' + Fmt.usd(p.cash) + ' cash vs ' + Fmt.usd(due90) + ' due).</div>'
      : '<div class="alert warn">Cash is short for the next 90 days of calls: ' + Fmt.usd(due90) + ' due vs ' + Fmt.usd(p.cash) + ' cash. Shortfall ' + Fmt.usd(due90 - p.cash) + '; the client may need to sell equities or bonds.</div>';
    return '<h1>Private Investments</h1><p class="sub">Source: fund administrator statements, capital call notices and K-1s. NAV arrives quarterly, often late.</p>' +
      '<div class="kpis"><div class="kpi"><div class="v">' + Fmt.usd(nav) + '</div><div class="l">Latest NAV</div></div>' +
      '<div class="kpi"><div class="v">' + Fmt.usd(unfunded) + '</div><div class="l">Unfunded commitments</div></div>' +
      '<div class="kpi"><div class="v">' + Fmt.usd(due90) + '</div><div class="l">Calls due in 90 days</div></div></div>' +
      '<div class="card" style="overflow-x:auto"><table><thead><tr><th>Fund</th><th>Commitment</th><th>Called</th><th>Unfunded</th><th>NAV</th><th>DPI</th><th>TVPI</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="grid two" style="margin-top:16px"><div class="card"><h2>Next 12 months: expected capital calls</h2>' + callRows + cover + '</div>' +
      '<div class="card"><h2>Key terms</h2><dl class="key"><dt>Unfunded commitment</dt><dd>Money promised to the fund but not yet requested. The main liquidity risk.</dd>' +
      '<dt>DPI</dt><dd>Cash returned divided by cash paid in. "Real money back."</dd>' +
      '<dt>TVPI</dt><dd>(Cash returned + current value) divided by cash paid in. Total value multiple.</dd></dl></div></div>';
  }
  window.TABS = window.TABS || [];
  window.TABS.push({ id: 'pevc', label: 'Private Investments', render: render });
})();
