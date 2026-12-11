// Document types the portal understands, the fields each one needs, and what approving one changes.
// To support a new kind of document, add one entry to TYPES. Every effect is pure: it returns a new portfolio.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./fmt.js'), require('./calc.js'), require('./ixbrl.js'));
  else root.DocTypes = factory(root.Fmt, root.Calc, root.Ixbrl);
})(typeof self !== 'undefined' ? self : this, function (Fmt, Calc, Ixbrl) {
  const clone = p => JSON.parse(JSON.stringify(p));
  const same = (a, b) => { a = String(a).toLowerCase().trim(); b = String(b).toLowerCase().trim(); return a.length > 0 && b.length > 0 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0); };
  const today = p => p.asOf;

  // Field kinds: text, money (above 0), number (above 0), signed (any sign), date, action (buy or sell).
  function parseValue(kind, raw) {
    const s = String(raw === null || raw === undefined ? '' : raw).trim();
    if (s === '') return { error: 'is missing' };
    if (kind === 'text') return { value: s };
    if (kind === 'action') {
      const a = s.toLowerCase();
      if (/^(sell|sold|sale)/.test(a)) return { value: 'sell' };
      if (/^(buy|bought|purchase)/.test(a)) return { value: 'buy' };
      return { error: 'must be buy or sell' };
    }
    if (kind === 'date') {
      const d = Ixbrl.dateFromText(s);
      return d ? { value: d } : { error: 'is not a date I can read (' + s + ')' };
    }
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s);
    const n = parseFloat(s.replace(/[()$,\s]|usd/gi, '').replace(/^-/, ''));
    if (!isFinite(n)) return { error: 'is not a number (' + s + ')' };
    const v = neg ? -n : n;
    if (kind === 'signed') return { value: v };
    if (v <= 0) return { error: 'must be above zero' };
    return { value: v };
  }

  const TYPES = {
    capital_call: {
      label: 'Private investments: capital call notice', tab: 'pevc',
      hint: 'A fund asking investors to send in money they promised.',
      fields: [
        { key: 'fund', label: 'Fund', kind: 'text' },
        { key: 'amount', label: 'Call amount', kind: 'money' },
        { key: 'dueDate', label: 'Due date', kind: 'date' }
      ],
      run: function (p, v) {
        const f = p.pevc.funds.find(x => same(x.name, v.fund));
        if (!f) return { error: 'No fund named "' + v.fund + '" in this portfolio, so I did not guess.' };
        const n = clone(p);
        n.pevc.calls.push({ fundId: f.id, amount: v.amount, due: v.dueDate });
        return { portfolio: n, changes: [
          { tab: 'pevc', text: 'Adds a ' + Fmt.usd(v.amount) + ' capital call due ' + v.dueDate + ' to ' + f.name },
          { tab: 'overview', text: 'Calls due in 90 days become ' + Fmt.usd(Calc.callsDue(n, 90)) + ' (now ' + Fmt.usd(Calc.callsDue(p, 90)) + ')' }
        ] };
      }
    },
    appraisal: {
      label: 'Real estate: property appraisal', tab: 'realestate',
      hint: 'A professional estimate of what a property is worth.',
      fields: [
        { key: 'property', label: 'Property', kind: 'text' },
        { key: 'value', label: 'Appraised value (whole property)', kind: 'money' },
        { key: 'valuationDate', label: 'Valuation date', kind: 'date' }
      ],
      run: function (p, v) {
        const hits = p.realEstate.filter(r => same(r.address, v.property) || same(v.property, r.address.split(',')[0]) || same(r.id, v.property));
        if (hits.length !== 1) return { error: hits.length ? 'More than one property matches "' + v.property + '".' : 'No property matching "' + v.property + '" in this portfolio, so I did not guess.' };
        const r0 = hits[0], n = clone(p), r = n.realEstate.find(x => x.id === r0.id);
        r.value = v.value; r.valuationDate = v.valuationDate;
        return { portfolio: n, changes: [
          { tab: 'realestate', text: r0.address + ' value changes from ' + Fmt.usd(r0.value) + ' to ' + Fmt.usd(v.value) + ', valued ' + v.valuationDate },
          { tab: 'overview', text: 'Real estate net equity changes by ' + Fmt.usd(Math.round((v.value - r0.value) * r0.ownership / 100)) + ' (your ownership share)' }
        ] };
      }
    },
    trade_confirmation: {
      label: 'Equities: trade confirmation', tab: 'equities',
      hint: 'Proof that shares of a stock were bought or sold.',
      fields: [
        { key: 'ticker', label: 'Ticker', kind: 'text' },
        { key: 'action', label: 'Action (buy or sell)', kind: 'action' },
        { key: 'shares', label: 'Shares', kind: 'number' },
        { key: 'price', label: 'Price per share', kind: 'money' },
        { key: 'tradeDate', label: 'Trade date', kind: 'date', optional: true }
      ],
      run: function (p, v) {
        const h0 = p.equities.holdings.find(x => x.ticker.toLowerCase() === v.ticker.toLowerCase());
        if (!h0) return { error: v.ticker + ' is not a current holding, so I did not guess. Add new holdings from the custodian export.' };
        const n = clone(p), h = n.equities.holdings.find(x => x.ticker === h0.ticker), amount = v.shares * v.price;
        if (v.action === 'sell') {
          if (v.shares > h0.shares) return { error: 'The trade sells ' + v.shares + ' shares but only ' + h0.shares + ' are held.' };
          h.cost = h.cost * (h0.shares - v.shares) / h0.shares; h.shares = h0.shares - v.shares; n.cash += amount;
        } else {
          if (amount > p.cash) return { error: 'The purchase costs ' + Fmt.usd(amount) + ' but cash is ' + Fmt.usd(p.cash) + '.' };
          h.cost += amount; h.shares = h0.shares + v.shares; n.cash -= amount;
        }
        n.equities.holdings = n.equities.holdings.filter(x => x.shares > 0);
        return { portfolio: n, changes: [
          { tab: 'equities', text: h0.ticker + ' goes from ' + h0.shares + ' to ' + (h0.shares + (v.action === 'sell' ? -v.shares : v.shares)) + ' shares' },
          { tab: 'overview', text: 'Cash ' + (v.action === 'sell' ? 'rises' : 'falls') + ' by ' + Fmt.usd(amount) + ' to ' + Fmt.usd(n.cash) }
        ] };
      }
    },
    bond_call: {
      label: 'Bonds: call or redemption notice', tab: 'bonds',
      hint: 'The issuer is paying a bond back early.',
      fields: [
        { key: 'issuer', label: 'Issuer', kind: 'text' },
        { key: 'parCalled', label: 'Par amount called', kind: 'money' },
        { key: 'redemptionPrice', label: 'Redemption price (per 100)', kind: 'number', optional: true },
        { key: 'redemptionDate', label: 'Redemption date', kind: 'date', optional: true }
      ],
      run: function (p, v) {
        const hits = p.bonds.filter(b => same(b.issuer, v.issuer));
        if (hits.length !== 1) return { error: hits.length ? 'More than one bond matches "' + v.issuer + '".' : 'No bond from "' + v.issuer + '" in this portfolio, so I did not guess.' };
        const b0 = hits[0];
        if (v.parCalled > b0.par) return { error: 'The notice calls ' + Fmt.usd(v.parCalled) + ' but only ' + Fmt.usd(b0.par) + ' is held.' };
        const n = clone(p), proceeds = v.parCalled * (v.redemptionPrice === undefined ? 100 : v.redemptionPrice) / 100;
        const b = n.bonds.find(x => x === n.bonds[p.bonds.indexOf(b0)]);
        b.par -= v.parCalled;
        n.bonds = n.bonds.filter(x => x.par > 0);
        n.cash += proceeds;
        return { portfolio: n, changes: [
          { tab: 'bonds', text: b0.issuer + ' bond ' + (v.parCalled === b0.par ? 'is called and removed' : 'par falls from ' + Fmt.usd(b0.par) + ' to ' + Fmt.usd(b0.par - v.parCalled)) },
          { tab: 'overview', text: Fmt.usd(proceeds) + ' of proceeds moves to cash, which becomes ' + Fmt.usd(n.cash) }
        ] };
      }
    },
    sec_filing: {
      label: 'Equities: SEC filing (10-Q or 10-K)', tab: 'equities',
      hint: 'A company\'s quarterly or yearly report. It only adds a note, and does not change holdings.',
      fields: [
        { key: 'ticker', label: 'Ticker', kind: 'text' },
        { key: 'company', label: 'Company', kind: 'text', optional: true },
        { key: 'form', label: 'Form', kind: 'text' },
        { key: 'periodEnd', label: 'Period ends', kind: 'date' },
        { key: 'revenue', label: 'Revenue', kind: 'signed', optional: true },
        { key: 'revenuePriorYear', label: 'Revenue a year earlier', kind: 'signed', optional: true },
        { key: 'netIncome', label: 'Net income', kind: 'signed', optional: true },
        { key: 'netIncomePriorYear', label: 'Net income a year earlier', kind: 'signed', optional: true },
        { key: 'epsDiluted', label: 'Diluted EPS', kind: 'signed', optional: true },
        { key: 'epsPriorYear', label: 'Diluted EPS a year earlier', kind: 'signed', optional: true },
        { key: 'cash', label: 'Cash', kind: 'signed', optional: true },
        { key: 'debt', label: 'Long-term debt', kind: 'signed', optional: true }
      ],
      run: function (p, v) {
        const n = clone(p);
        n.filings = (n.filings || []).concat([Object.assign({}, v)]);
        const growth = (a, b) => (a !== undefined && b ? ' (' + (a >= b ? 'up ' : 'down ') + Math.abs((a - b) / Math.abs(b) * 100).toFixed(1) + '% from a year earlier)' : '');
        const held = p.equities.holdings.some(h => h.ticker.toLowerCase() === v.ticker.toLowerCase());
        const bits = [];
        if (v.revenue !== undefined) bits.push('revenue ' + Fmt.usdShort(v.revenue) + growth(v.revenue, v.revenuePriorYear));
        if (v.netIncome !== undefined) bits.push('net income ' + Fmt.usdShort(v.netIncome) + growth(v.netIncome, v.netIncomePriorYear));
        return { portfolio: n, changes: [
          { tab: 'equities', text: 'Adds a filing note for ' + v.ticker.toUpperCase() + ' (' + v.form + ', period ending ' + v.periodEnd + ')' + (bits.length ? ': ' + bits.join('; ') : '') + (held ? '' : '. ' + v.ticker.toUpperCase() + ' is not currently held') },
          { tab: 'overview', text: 'No holdings or cash change. This document only adds a note.' }
        ] };
      }
    }
  };

  const keys = () => Object.keys(TYPES);

  // Turns the raw list [{key, value, quote, confidence}] into checked values for one type.
  function normalize(typeKey, rawFields) {
    const t = TYPES[typeKey];
    if (!t) return { values: {}, evidence: [], problems: ['This document type is not supported.'] };
    const byKey = {};
    (rawFields || []).forEach(f => { if (f && !(f.key in byKey)) byKey[f.key] = f; });
    const values = {}, evidence = [], problems = [];
    t.fields.forEach(def => {
      const raw = byKey[def.key];
      if (!raw || String(raw.value === undefined || raw.value === null ? '' : raw.value).trim() === '') {
        if (!def.optional) problems.push(def.label + ' is missing from the document.');
        return;
      }
      const r = parseValue(def.kind, raw.value);
      if (r.error) { problems.push(def.label + ' ' + r.error + '.'); return; }
      values[def.key] = r.value;
      evidence.push({ key: def.key, label: def.label, value: r.value, quote: String(raw.quote || '').slice(0, 300), confidence: ['high', 'medium', 'low'].indexOf(raw.confidence) >= 0 ? raw.confidence : 'low' });
    });
    return { values: values, evidence: evidence, problems: problems };
  }

  function display(def, v) {
    if (/^eps/.test(def.key)) return (v < 0 ? '-$' : '$') + Math.abs(v).toFixed(2);
    if (def.kind === 'money' || (def.kind === 'signed' && Math.abs(v) >= 1000)) return Fmt.usd(v);
    return String(v);
  }

  // Checks the values against a portfolio and returns the preview. ok is false when anything is wrong.
  function plan(typeKey, values, portfolio) {
    const t = TYPES[typeKey], problems = [];
    if (!t) return { ok: false, problems: ['This document type is not supported.'], changes: [] };
    const r = t.run(portfolio, values);
    if (r.error) problems.push(r.error);
    return { ok: problems.length === 0, problems: problems, changes: r.changes || [] };
  }

  // Applies the effect to a portfolio. Returns the new portfolio, or null if it no longer fits.
  function apply(typeKey, values, portfolio) {
    const t = TYPES[typeKey], r = t ? t.run(portfolio, values) : { error: 'unsupported' };
    return r.error ? null : r.portfolio;
  }

  return { TYPES: TYPES, keys: keys, normalize: normalize, plan: plan, apply: apply, parseValue: parseValue, display: display };
});
