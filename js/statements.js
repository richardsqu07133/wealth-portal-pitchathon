// Reads a rendered 10-Q or 10-K page (statement tables as plain text, no XBRL tags) without any AI.
// It is deliberately cautious: it only reports a number when the row and the column can be matched with certainty,
// and returns null when the page does not look like this layout, so the caller can offer the AI path instead.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ixbrl.js'));
  else root.Statements = factory(root.Ixbrl);
})(typeof self !== 'undefined' ? self : this, function (Ixbrl) {
  const DATE = '[A-Z][a-z]{2,8}\\.? \\d{1,2}, \\d{4}';
  const NUM = '\\$?\\s*\\(?-?[\\d,]+(?:\\.\\d+)?\\)?';

  function toText(html) {
    return html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
      .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d))
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  }

  function numberOf(tok) {
    const t = tok.replace(/[$\s]/g, '');
    if (/^[-—–]+$/.test(t)) return 0;
    const neg = /^\(.*\)$/.test(t) || /^-/.test(t), n = parseFloat(t.replace(/[(),-]/g, ''));
    return isFinite(n) ? (neg ? -n : n) : null;
  }

  // Finds "Label  $ 1  $ 2 ..." and returns its numbers, or null. Needs the label to be followed directly by numbers.
  function row(text, labelRe, from, within, needDollar) {
    const seg = text.slice(from, from + within);
    const re = new RegExp('(?:^|[^A-Za-z])(' + labelRe + ')((?:\\s+' + NUM + '){1,8})(?![\\d,.])', 'i');
    const m = re.exec(seg);
    if (!m) return null;
    if (needDollar && !/\$/.test(m[2])) return null;
    const nums = m[2].trim().split(/\s+(?=\$|\(?-?[\d])/).map(x => numberOf(x.replace(/^\$\s*/, ''))).filter(x => x !== null);
    return { nums: nums, at: from + m.index, quote: (m[1] + m[2]).replace(/\s+/g, ' ').trim() };
  }

  const dayNumber = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;

  // Returns null if this is not a page of that kind. Otherwise { fields, summary }, or { fields: [], reason } when it is
  // recognized but the figures could not be matched safely.
  function summary(html) {
    if (typeof html !== 'string') return null;
    const text = toText(html);
    const form = (text.match(/Document Type\s+(10-[QK](?:\/A)?)\b/) || [])[1];
    const pe = (text.match(new RegExp('Document Period End Date\\s+(' + DATE + ')')) || [])[1];
    const periodEnd = pe ? Ixbrl.dateFromText(pe) : null;
    if (!form || !periodEnd) return null;
    const ticker = (text.match(/Trading Symbol\s+([A-Z.]{1,6})\b/) || [])[1];
    let company = (text.match(/Entity Registrant Name\s+(.+?)\s+(?:Entity (?:Central Index Key|Incorporation|File Number|Address|Tax)|Current Fiscal Year End Date|Title of)/) || [])[1];
    if (company && company.length > 80) company = null; // a runaway match is worse than none

    const fields = [];
    const add = (key, value, quote) => fields.push({ key: key, value: String(value), quote: quote, confidence: 'medium' });
    if (ticker) add('ticker', ticker, 'Trading Symbol ' + ticker);
    if (company) add('company', company.trim(), 'Entity Registrant Name ' + company.trim());
    add('form', form, 'Document Type ' + form);
    add('periodEnd', periodEnd, 'Document Period End Date ' + pe);

    // Income statement: a header like "3 Months Ended 9 Months Ended Oct. 25, 2026 Oct. 26, 2025 Oct. 25, 2026 Oct. 26, 2025".
    const hdr = new RegExp('((?:\\d+ Months Ended\\s+)+)((?:' + DATE + '\\s*)+)', 'g');
    const wantMonths = /^10-K/.test(form) ? 12 : 3;
    let h, col = null, hdrEnd = 0, units = 1, unitsText = '';
    while ((h = hdr.exec(text))) {
      const groups = h[1].match(/\d+/g).map(Number), dates = h[2].match(new RegExp(DATE, 'g')).map(Ixbrl.dateFromText);
      if (dates.length % groups.length !== 0 || dates.some(d => !d)) continue;
      const per = dates.length / groups.length, g = groups.indexOf(wantMonths);
      if (g < 0 || per < 2) continue;
      const cols = dates.slice(g * per, g * per + per);
      const cur = cols.findIndex(d => Math.abs(dayNumber(d) - dayNumber(periodEnd)) <= 5);
      const pri = cols.findIndex(d => Math.abs(dayNumber(d) - (dayNumber(periodEnd) - 365)) <= 10);
      if (cur < 0) continue;
      col = { count: dates.length, cur: g * per + cur, pri: pri < 0 ? null : g * per + pri };
      hdrEnd = h.index + h[0].length;
      const before = text.slice(Math.max(0, h.index - 200), h.index) + ' ' + text.slice(h.index, h.index + h[0].length);
      const u = /in (millions|thousands|billions)/i.exec(before);
      unitsText = u ? u[0] : '';
      units = u ? { millions: 1e6, thousands: 1e3, billions: 1e9 }[u[1].toLowerCase()] : 1;
      break;
    }
    if (!col) return { fields: [], reason: 'Found the cover page but not an income statement with ' + wantMonths + '-month columns.', cover: true };

    function pull(key, labelRe, opts) {
      opts = opts || {};
      const r = row(text, labelRe, hdrEnd, opts.within || 9000, opts.needDollar);
      if (!r) return;
      if (r.nums.length !== col.count) return; // columns do not line up with the header, so do not guess
      const scale = opts.perShare ? 1 : units, note = ' [' + (unitsText ? unitsText + '; ' : '') + wantMonths + ' months ended ' + periodEnd + ']';
      add(key, r.nums[col.cur] * scale, r.quote + note);
      if (col.pri !== null && opts.prior) add(opts.prior, r.nums[col.pri] * scale, r.quote + note + ' (a year earlier)');
    }
    pull('revenue', '(?:Total net revenues?|Total revenues?|Net revenues?|Revenues?|Net sales|Total net sales)', { prior: 'revenuePriorYear' });
    pull('netIncome', 'Net income', { prior: 'netIncomePriorYear' });
    pull('epsDiluted', 'Diluted(?: \\(in dollars per share\\)| earnings per share| net income per share)?', { perShare: true, needDollar: true, prior: 'epsPriorYear' });

    // Balance sheet: two date columns, the period end first. Only trust the row if the dates just above it say so.
    // The balance sheet can sit far from the income statement, so try each matching row until one has the right dates above it.
    for (let from = hdrEnd, tries = 0; tries < 8; tries++) {
      const bs = row(text, 'Cash and cash equivalents', from, 400000);
      if (!bs) break;
      from = bs.at + 10;
      if (bs.nums.length !== 2) continue;
      const near = text.slice(Math.max(0, bs.at - 700), bs.at);
      const ds = (near.match(new RegExp(DATE, 'g')) || []).slice(-2).map(Ixbrl.dateFromText);
      if (ds.length === 2 && ds[0] && Math.abs(dayNumber(ds[0]) - dayNumber(periodEnd)) <= 5) {
        add('cash', bs.nums[0] * units, bs.quote + ' [' + (unitsText ? unitsText + '; ' : '') + 'balance sheet at ' + periodEnd + ']');
        break;
      }
    }
    const keys = fields.map(f => f.key);
    if (keys.indexOf('revenue') < 0 || keys.indexOf('ticker') < 0) return { fields: [], reason: 'Could not match the revenue row or the ticker with certainty.', cover: true };
    return { fields: fields, summary: 'Statement tables read directly from the page' + (company ? ' (' + company.trim() + ')' : '') + ', no AI. Check each value against the quoted row.' };
  }

  return { summary: summary, toText: toText };
});
