// Bonds tab (owner: Richards)
(function () {
  function render(p) {
    const val = b => b.par * b.price / 100;
    const total = p.bonds.reduce((s, b) => s + val(b), 0);
    const wavg = k => p.bonds.reduce((s, b) => s + b[k] * val(b), 0) / total;
    const rows = p.bonds.map(b => '<tr class="bond"><td>' + b.issuer + ' <span class="note">' + b.type + ' · ' + b.account + '</span></td><td>' + Fmt.usd(b.par) + '</td><td>' + b.coupon.toFixed(2) + '%</td><td>' +
      b.maturity + '</td><td>' + b.price.toFixed(1) + '</td><td>' + b.ytm.toFixed(2) + '%</td><td>' + b.rating + '</td><td>' + Fmt.usd(val(b)) + '</td></tr>').join('');
    return '<h1>Bonds</h1><p class="sub">Source: custodian export; prices from a pricing vendor in a later phase (often estimated).</p>' +
      '<div class="kpis"><div class="kpi"><div class="v">' + Fmt.usd(total) + '</div><div class="l">Market value</div></div>' +
      '<div class="kpi"><div class="v">' + wavg('ytm').toFixed(2) + '%</div><div class="l">Weighted YTM</div></div>' +
      '<div class="kpi"><div class="v">' + wavg('duration').toFixed(1) + '</div><div class="l">Weighted duration (years)</div></div></div>' +
      '<div class="card"><table><thead><tr><th>Issuer</th><th>Par</th><th>Coupon</th><th>Maturity</th><th>Price</th><th>YTM</th><th>Rating</th><th>Value</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="card" style="margin-top:16px"><dl class="key"><dt>YTM (yield to maturity)</dt><dd>Total annual return if the bond is held until it is repaid.</dd>' +
      '<dt>Duration</dt><dd>Roughly how much the price falls if interest rates rise 1%. A duration of 5 means about -5%.</dd>' +
      '<dt>Price</dt><dd>Quoted as a percent of par. 98.5 means $985 per $1,000.</dd></dl></div>';
  }
  window.TABS = window.TABS || [];
  window.TABS.push({ id: 'bonds', label: 'Bonds', render: render });
})();
