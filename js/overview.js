// Overview tab: totals, allocation vs target, alerts, next-dollar calculator.
(function () {
  const parseAmount = v => Number(String(v).replace(/[$,\s]/g, ''));

  function allocRow(a) {
    const over = a.drift > 0.05;
    const fillW = Math.min(100, a.current / 40 * 100), markL = Math.min(100, a.target / 40 * 100);
    const dr = a.id === 'cash' ? '' : '<span class="drift ' + (a.drift > 0 ? 'pos' : 'neg') + '">' + (a.drift > 0 ? '+' : '') + a.drift.toFixed(1) + ' pts</span>';
    return '<div class="alloc-row"><div><div class="nm">' + a.label + '</div><div class="val">' + Fmt.usd(a.value) + '</div></div>' +
      '<div class="track"><div class="fill' + (over ? ' over' : '') + '" style="width:' + fillW + '%"></div><div class="mark" style="left:' + markL + '%"></div></div>' +
      '<div class="nums">' + Fmt.pct(a.current) + ' now<br><span class="val">' + Fmt.pct(a.target) + ' target</span> ' + dr + '</div></div>';
  }

  function resultHTML(p, amount) {
    amount = Math.round(amount);
    if (!(amount >= 1) || !isFinite(amount)) return '<p class="msg">Enter an amount above $0 to see where it should go.</p>';
    const r = Calc.nextDollar(p, amount);
    let h = '<table><tr><th>Where</th><th>Amount</th><th>Note</th></tr>';
    if (r.reserved > 0) h += '<tr><td>Reserved for capital calls</td><td>' + Fmt.usd(r.reserved) + '</td><td class="note">due within 90 days</td></tr>';
    r.splits.forEach(s => {
      h += '<tr><td>' + Calc.LABELS[s.id] + '</td><td>' + Fmt.usd(s.amount) + '</td><td>' +
        (s.note === 'buy' ? 'add to position' : '<span class="pill">needs a deal</span>') + '</td></tr>';
    });
    h += '</table>';
    if (!r.splits.length && r.unallocated === 0 && r.reserved > 0) h += '<p class="msg">All ' + Fmt.usd(r.reserved) + ' is set aside for capital calls due within 90 days; nothing left to invest.</p>';
    else if (!r.splits.length && r.unallocated > 0) h += '<p class="msg">No underweight class. ' + Fmt.usd(r.unallocated) + ' stays in cash.</p>';
    else if (r.unallocated > 0) h += '<p class="msg">' + Fmt.usd(r.unallocated) + ' is left over because every underweight class has reached its target.</p>';
    h += '<p class="note">Mix after: ' + r.after.map(x => Calc.LABELS[x.id] + ' ' + Fmt.pct(x.current)).join(' · ') + '</p>';
    return h;
  }

  function render(p) {
    const alloc = Calc.allocation(p);
    return '<h1>' + p.client.name + '</h1><p class="sub">Total portfolio as of ' + p.asOf + '</p>' +
      '<div class="kpis"><div class="kpi"><div class="v">' + Fmt.usd(Calc.total(p)) + '</div><div class="l">Total portfolio</div></div>' +
      '<div class="kpi"><div class="v">' + Fmt.usd(Calc.callsDue(p, 90)) + '</div><div class="l">Capital calls due in 90 days</div></div>' +
      '<div class="kpi"><div class="v">' + Fmt.usd(p.cash) + '</div><div class="l">Cash</div></div></div>' +
      '<div class="grid two"><div class="card"><h2>Mix vs target</h2>' + alloc.map(allocRow).join('') + '</div>' +
      '<div class="card"><h2>Alerts</h2>' + Calc.alerts(p).map(a => '<div class="alert ' + a.severity + '">' + a.text + '</div>').join('') + '</div></div>' +
      '<div class="card nd" style="margin-top:16px"><h2>Where should the next dollar go?</h2>' +
      '<label>Amount <input id="nd-amount" type="text" inputmode="numeric" value="100000"></label> ' +
      '<button class="btn" id="nd-go">Recommend</button><div id="nd-result">' + resultHTML(p, 100000) + '</div></div>';
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'nd-amount') document.getElementById('nd-go').click();
  });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('#nd-go')) return;
    const out = document.getElementById('nd-result');
    out.innerHTML = resultHTML(App.state.portfolio, parseAmount(document.getElementById('nd-amount').value));
  });

  window.TABS = window.TABS || [];
  window.TABS.push({ id: 'overview', label: 'Overview', render: render });
})();
