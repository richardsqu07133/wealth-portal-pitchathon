// Proposal tab: a guided four-step flow (Current, Proposed, Compare, Client proposal).
// State lives in App.state.proposal so edits survive tab switches and uploaded updates to the portfolio.
(function () {
  const IDS = Calc.IDS;
  const NAMES = ['Current', 'Proposed', 'Compare', 'Client proposal'];
  const WHAT = {
    equities: p => p.equities.holdings.length + ' positions',
    bonds: p => p.bonds.length + ' bonds',
    realEstate: p => p.realEstate.length + ' properties',
    pevc: p => p.pevc.funds.length + ' funds',
    cash: () => 'Cash and equivalents'
  };
  const TAB = { equities: 'equities', bonds: 'bonds', realEstate: 'realestate', pevc: 'pevc' };
  const signed = n => Math.abs(n) < 0.5 ? '$0' : (n > 0 ? '+' : '-') + Fmt.usd(Math.abs(n));
  const num = n => String(+Number(n).toFixed(2));

  function S() { const s = App.state; if (!s.proposal) s.proposal = { step: 1, proposed: null, newMoney: 0 }; return s.proposal; }
  function proposed(p) { const s = S(); if (!s.proposed) s.proposed = Proposal.start(p); return s.proposed; }
  const valid = p => Proposal.validate(proposed(p)).ok;
  const plan = p => Proposal.plan(p, proposed(p), S().newMoney);

  function stepper(p) {
    const ok = valid(p), cur = S().step;
    return '<ol class="stepper no-print">' + NAMES.map((n, i) => {
      const k = i + 1, locked = k >= 3 && !ok;
      return '<li><button class="step' + (k === cur ? ' active' : '') + '" data-pstep="' + k + '"' + (locked ? ' disabled title="Make the proposed mix total 100% first"' : '') + '><span class="num">' + k + '</span> ' + n + '</button></li>';
    }).join('') + '</ol>';
  }

  function step1(p) {
    const alloc = Calc.allocation(p);
    const rows = alloc.map(a => '<tr class="prop-row"><td><b>' + a.label + '</b></td><td>' + WHAT[a.id](p) + (TAB[a.id] ? ' <button class="btn ghost small" data-goto="' + TAB[a.id] + '">View</button>' : '') + '</td><td>' + Fmt.usd(a.value) +
      '</td><td>' + Fmt.pct(a.current) + '</td><td style="width:22%"><div class="track"><div class="fill" style="width:' + Math.min(100, a.current / 40 * 100) + '%"></div></div></td></tr>').join('');
    return '<div class="card"><h2>What ' + p.client.name + ' owns today</h2>' +
      '<table><thead><tr><th>Asset class</th><th>What is in it</th><th>Value</th><th>Share</th><th></th></tr></thead><tbody>' + rows +
      '<tr><td><b>Total</b></td><td></td><td><b>' + Fmt.usd(Calc.total(p)) + '</b></td><td>100%</td><td></td></tr></tbody></table>' +
      '<p class="note">Taken from the other tabs. Approved uploads update this automatically. Real estate is shown as the client\'s share after debt.</p></div>' +
      '<p class="nav no-print"><button class="btn" id="p-next">Next: design the proposed mix</button></p>';
  }

  function cellsFor(r) {
    const later = signed(r.later) + (r.illiquid && Math.abs(r.later) >= 0.5 ? '<br><span class="note">Gradual, ' + ASSUMPTIONS.classes[r.id].gradual + '</span>' : (Math.abs(r.later) >= 0.5 ? '<br><span class="note">As hard-to-sell holdings shrink</span>' : ''));
    return { change: signed(r.change), now: signed(r.now), later: later };
  }

  function step2(p) {
    const st = proposed(p), pl = plan(p), v = Proposal.validate(st);
    const rows = pl.rows.map(r => {
      const c = cellsFor(r);
      return '<tr data-id="' + r.id + '"><td><b>' + r.label + '</b>' + (r.illiquid ? ' <span class="pill">hard to sell</span>' : '') + '</td><td>' + Fmt.usd(r.value) + '<br><span class="note">' + Fmt.pct(r.currentPct) + '</span></td>' +
        '<td><input class="pct-input" data-pct="' + r.id + '" inputmode="decimal" aria-label="Proposed percent for ' + r.label + '" value="' + num(st[r.id]) + '"> %</td>' +
        '<td class="c-change">' + c.change + '</td><td class="c-now">' + c.now + '</td><td class="c-later">' + c.later + '</td></tr>';
    }).join('');
    return '<div class="card"><h2>Design the proposed mix</h2>' +
      '<p class="note">It starts from the target mix. Change any percentage; the total must be 100%. The advisor decides: every number here can be edited.</p>' +
      '<div style="overflow-x:auto"><table><thead><tr><th>Asset class</th><th>Today</th><th>Proposed</th><th>Total change</th><th>First step (now)</th><th>Later (gradual)</th></tr></thead><tbody id="p-plan-body">' + rows +
      '<tr><td><b>Total</b></td><td></td><td><b id="p-total">' + (v.ok || !isNaN(v.total) ? num(v.total) + '%' : '-') + '</b></td><td colspan="3"><span id="p-status" class="status"></span></td></tr></tbody></table></div>' +
      '<p><label>New money to add (optional) <input id="new-money" class="money-input" inputmode="numeric" value="' + (S().newMoney || 0) + '"></label> ' +
      '<span class="note">New money goes first into real estate or private investments if they need to grow.</span></p>' +
      '<dl class="key"><dt>Hard to sell</dt><dd>Real estate and private investments can take months or years to sell. Increases use new money first; decreases happen gradually (for example, selling one property over time or letting a fund return money), never all at once.</dd></dl></div>' +
      '<p class="nav no-print"><button class="btn ghost" id="p-back">Back</button> <button class="btn ghost" id="p-reset">Reset to target mix</button> <button class="btn" id="p-next"' + (v.ok ? '' : ' disabled') + '>Next: compare</button></p>';
  }

  function step3(p) { return '<div class="card"><p class="msg">Compare is coming next.</p></div>'; }
  function step4(p) { return '<div class="card"><p class="msg">Client proposal is coming next.</p></div>'; }

  function render(p) {
    const s = S();
    if (s.step >= 3 && !valid(p)) s.step = 2;
    const body = [step1, step2, step3, step4][s.step - 1](p);
    const h = '<h1>Proposal</h1><p class="sub">Pull together everything ' + p.client.name + ' owns, design a better mix, and hand the client a clear proposal.</p>';
    const el = null;
    setTimeout(function () { if (App.state.active === 'proposal' && S().step === 2) refresh(App.state.portfolio); }, 0);
    return h + stepper(p) + body;
  }

  // Live update of the numbers while typing; inputs themselves are never re-rendered.
  function refresh(p) {
    const view = document.getElementById('p-plan-body');
    if (!view) return;
    const st = proposed(p), v = Proposal.validate(st), pl = plan(p);
    pl.rows.forEach(r => {
      const row = view.querySelector('tr[data-id="' + r.id + '"]'), c = cellsFor(r);
      row.querySelector('.c-change').innerHTML = c.change; row.querySelector('.c-now').innerHTML = c.now; row.querySelector('.c-later').innerHTML = c.later;
    });
    document.getElementById('p-total').textContent = isNaN(v.total) ? '-' : num(v.total) + '%';
    const status = document.getElementById('p-status');
    status.className = 'status ' + (v.ok ? 'ok' : 'bad');
    status.textContent = v.error ? v.error : v.ok ? 'Total is 100%' : (v.remaining > 0 ? 'Add ' + num(v.remaining) + '% to reach 100%' : 'Remove ' + num(-v.remaining) + '% to reach 100%');
    const next = document.getElementById('p-next'); if (next) next.disabled = !v.ok;
    const steps = document.querySelectorAll('[data-pstep="3"],[data-pstep="4"]');
    steps.forEach(b => { b.disabled = !v.ok; });
  }

  document.addEventListener('input', function (e) {
    const p = App.state.portfolio, t = e.target;
    if (t.matches && t.matches('input[data-pct]')) {
      const raw = t.value.trim();
      proposed(p)[t.getAttribute('data-pct')] = raw === '' ? NaN : Number(raw);
      refresh(p);
    } else if (t.id === 'new-money') {
      const n = Number(String(t.value).replace(/[$,\s]/g, ''));
      S().newMoney = isFinite(n) && n > 0 ? n : 0;
      refresh(p);
    }
  });

  document.addEventListener('click', function (e) {
    const p = App.state.portfolio, s = S();
    const stepBtn = e.target.closest('[data-pstep]');
    if (stepBtn && !stepBtn.disabled) { s.step = +stepBtn.getAttribute('data-pstep'); App.render(); return; }
    if (e.target.closest('#p-next') && !e.target.closest('#p-next').disabled) { s.step = Math.min(4, s.step + 1); App.render(); window.scrollTo(0, 0); return; }
    if (e.target.closest('#p-back')) { s.step = Math.max(1, s.step - 1); App.render(); window.scrollTo(0, 0); return; }
    if (e.target.closest('#p-reset')) { s.proposed = Proposal.start(p); s.newMoney = 0; App.render(); return; }
    if (e.target.closest('#p-print')) { window.print(); }
  });

  window.TABS = window.TABS || [];
  window.TABS.push({ id: 'proposal', label: 'Proposal', render: render });
})();
