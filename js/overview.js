// Overview tab: totals, allocation vs target, alerts.
(function () {
  function allocRow(a) {
    const over = a.drift > 0.05;
    const fillW = Math.min(100, a.current / 40 * 100), markL = Math.min(100, a.target / 40 * 100);
    const dr = a.id === 'cash' ? '' : '<span class="drift ' + (a.drift > 0 ? 'pos' : 'neg') + '">' + (a.drift > 0 ? '+' : '') + a.drift.toFixed(1) + ' pts</span>';
    return '<div class="alloc-row"><div><div class="nm">' + a.label + '</div><div class="val">' + Fmt.usd(a.value) + '</div></div>' +
      '<div class="track"><div class="fill' + (over ? ' over' : '') + '" style="width:' + fillW + '%"></div><div class="mark" style="left:' + markL + '%"></div></div>' +
      '<div class="nums">' + Fmt.pct(a.current) + ' now<br><span class="val">' + Fmt.pct(a.target) + ' target</span> ' + dr + '</div></div>';
  }

  function render(p) {
    const alloc = Calc.allocation(p);
    return '<h1>' + p.client.name + '</h1><p class="sub">Total portfolio as of ' + p.asOf + '</p>' +
      '<div class="kpis"><div class="kpi"><div class="v">' + Fmt.usd(Calc.total(p)) + '</div><div class="l">Total portfolio</div></div>' +
      '<div class="kpi"><div class="v">' + Fmt.usd(Calc.callsDue(p, 90)) + '</div><div class="l">Capital calls due in 90 days</div></div>' +
      '<div class="kpi"><div class="v">' + Fmt.usd(p.cash) + '</div><div class="l">Cash</div></div></div>' +
      '<div class="grid two"><div class="card"><h2>Mix vs target</h2>' + alloc.map(allocRow).join('') + '</div>' +
      '<div class="card"><h2>Alerts</h2>' + Calc.alerts(p).map(a => '<div class="alert ' + a.severity + '">' + a.text + '</div>').join('') + '</div></div>';
  }

  window.TABS = window.TABS || [];
  window.TABS.push({ id: 'overview', label: 'Overview', render: render });
})();
