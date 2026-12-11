(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Fmt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function usd(n) {
    const sign = n < 0 ? '-' : '';
    return sign + '$' + Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function usdShort(n) {
    const a = Math.abs(n), sign = n < 0 ? '-' : '';
    if (a >= 1e9) return sign + '$' + +(a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return sign + '$' + +(a / 1e6).toFixed(2) + 'M';
    if (a >= 1e3) return sign + '$' + +(a / 1e3).toFixed(1) + 'K';
    return sign + '$' + Math.round(a);
  }
  function pct(n, d) {
    return n.toFixed(d === undefined ? 1 : d) + '%';
  }
  return { usd: usd, usdShort: usdShort, pct: pct };
});
