// Reads the numbers tagged inside an SEC filing (inline XBRL) without any AI. Pure, works offline.
// Each tag names a fact exactly (for example us-gaap:Revenues), so the values are exact, not guessed.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Ixbrl = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  const ABBREV = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  // Several tag names can mean the same thing, so each field lists the ones we accept, best first.
  const CONCEPTS = {
    revenue: ['us-gaap:Revenues', 'us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax', 'us-gaap:SalesRevenueNet'],
    netIncome: ['us-gaap:NetIncomeLoss', 'us-gaap:ProfitLoss'],
    eps: ['us-gaap:EarningsPerShareDiluted', 'us-gaap:EarningsPerShareBasicAndDiluted'],
    cash: ['us-gaap:CashAndCashEquivalentsAtCarryingValue'],
    debt: ['us-gaap:LongTermDebtNoncurrent', 'us-gaap:LongTermDebt']
  };

  function detect(text) { return typeof text === 'string' && /<ix:nonFraction\b/i.test(text); }

  const strip = s => s.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

  function attrs(tagText) {
    const o = {};
    tagText.replace(/([\w:.-]+)\s*=\s*"([^"]*)"/g, function (m, k, v) { o[k] = v; return m; });
    return o;
  }

  function dateFromText(t) {
    t = String(t || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const m = t.match(/^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/);
    if (!m) return null;
    const mon = MONTHS[m[1].toLowerCase()] || ABBREV[m[1].slice(0, 3).toLowerCase()];
    if (!mon || (!MONTHS[m[1].toLowerCase()] && m[1].length > 4)) return null; // abbreviations like Oct. or Sept.
    return m[3] + '-' + String(mon).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0');
  }

  const dayNumber = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
  const daysBetween = (a, b) => dayNumber(b) - dayNumber(a);

  function contexts(html) {
    const out = {}, re = /<(?:xbrli:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/gi;
    let m;
    while ((m = re.exec(html))) {
      const body = m[2], pick = tag => { const x = body.match(new RegExp('<(?:xbrli:)?' + tag + '>\\s*(\\d{4}-\\d{2}-\\d{2})', 'i')); return x ? x[1] : null; };
      out[m[1]] = { start: pick('startDate'), end: pick('endDate') || pick('instant'), instant: !!pick('instant'), dimensional: /<xbrldi:(?:explicit|typed)Member/i.test(body) };
    }
    return out;
  }

  function facts(html, ctx) {
    const out = [], re = /<ix:nonFraction\b([^>]*)>([\s\S]*?)<\/ix:nonFraction>/gi;
    let m;
    while ((m = re.exec(html))) {
      const a = attrs(m[1]), text = strip(m[2]), c = ctx[a.contextRef];
      if (!a.name || !c || /^true$/i.test(a['xsi:nil'] || '')) continue;
      let num;
      if (/zero-?dash|fixed-zero/i.test(a.format || '') || /^[-—–]+$/.test(text)) num = 0;
      else num = parseFloat(/num-?comma-?decimal/i.test(a.format || '') ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, ''));
      if (!isFinite(num)) continue;
      num *= Math.pow(10, +a.scale || 0);
      if (a.sign === '-') num = -num;
      out.push({ name: a.name, value: num, shown: text, scale: +a.scale || 0, ctx: c });
    }
    return out;
  }

  function dei(html) {
    const out = {}, re = /<ix:nonNumeric\b([^>]*)>([\s\S]*?)<\/ix:nonNumeric>/gi;
    let m;
    while ((m = re.exec(html))) { const a = attrs(m[1]); if (a.name && /^dei:/.test(a.name) && !(a.name in out)) out[a.name] = strip(m[2]); }
    return out;
  }

  // Returns null if the text is not an inline XBRL filing. Otherwise: { fields: [{key, value, quote, confidence}], summary }.
  function summary(html) {
    if (!detect(html)) return null;
    const ctx = contexts(html), fs = facts(html, ctx), d = dei(html);
    const form = (d['dei:DocumentType'] || '').trim();
    let periodEnd = dateFromText(d['dei:DocumentPeriodEndDate']);
    if (!periodEnd) {
      const ends = fs.filter(f => !f.ctx.instant && f.ctx.end).map(f => f.ctx.end).sort();
      periodEnd = ends.length ? ends[ends.length - 1] : null;
    }
    const annual = /^10-K/i.test(form), range = annual ? [350, 380] : [80, 100];
    const priorEnd = periodEnd ? new Date((dayNumber(periodEnd) - 365) * 86400000).toISOString().slice(0, 10) : null;

    function pickFact(kind, which) {
      const names = CONCEPTS[kind];
      for (const name of names) {
        const hit = fs.find(f => {
          if (f.name !== name || f.ctx.dimensional || !f.ctx.end || !periodEnd) return false;
          const target = which === 'prior' ? priorEnd : periodEnd, tol = which === 'prior' ? 10 : 5;
          if (Math.abs(daysBetween(f.ctx.end, target)) > tol) return false;
          if (kind === 'cash' || kind === 'debt') return f.ctx.instant && which === 'current';
          if (f.ctx.instant || !f.ctx.start) return false;
          const len = daysBetween(f.ctx.start, f.ctx.end);
          return len >= range[0] && len <= range[1];
        });
        if (hit) return hit;
      }
      return null;
    }

    const fields = [];
    const add = (key, value, quote) => { if (value !== undefined && value !== null && value !== '') fields.push({ key: key, value: String(value), quote: quote, confidence: 'high' }); };
    add('ticker', d['dei:TradingSymbol'], 'dei:TradingSymbol = ' + d['dei:TradingSymbol']);
    add('company', d['dei:EntityRegistrantName'], 'dei:EntityRegistrantName = ' + d['dei:EntityRegistrantName']);
    add('form', form, 'dei:DocumentType = ' + form);
    add('periodEnd', periodEnd, 'dei:DocumentPeriodEndDate = ' + (d['dei:DocumentPeriodEndDate'] || periodEnd));
    [['revenue', 'revenue', 'current', 'revenue'], ['revenuePriorYear', 'revenue', 'prior', 'revenue a year earlier'],
     ['netIncome', 'netIncome', 'current', 'net income'], ['netIncomePriorYear', 'netIncome', 'prior', 'net income a year earlier'],
     ['epsDiluted', 'eps', 'current', 'diluted EPS'], ['epsPriorYear', 'eps', 'prior', 'diluted EPS a year earlier'],
     ['cash', 'cash', 'current', 'cash'], ['debt', 'debt', 'current', 'long-term debt']].forEach(function (r) {
      const f = pickFact(r[1], r[2]);
      if (f) add(r[0], f.value, f.name + ' (' + r[3] + '), shown as ' + f.shown + (f.scale ? ' with scale ' + f.scale : ''));
    });
    return { fields: fields, summary: 'Inline XBRL filing' + (form ? ' (' + form + ')' : '') + (d['dei:EntityRegistrantName'] ? ' from ' + d['dei:EntityRegistrantName'] : '') + '. Numbers were read from the filing tags, not estimated.' };
  }

  return { detect: detect, summary: summary, dateFromText: dateFromText };
});
