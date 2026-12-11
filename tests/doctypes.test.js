const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const seed = require('../js/data.js');
const D = require('../js/doctypes.js');
const I = require('../js/ixbrl.js');
const Calc = require('../js/calc.js');

const f = (key, value) => ({ key: key, value: value, quote: 'q', confidence: 'high' });
const run = (type, raws, p) => { const n = D.normalize(type, raws); assert.deepStrictEqual(n.problems, []); const pl = D.plan(type, n.values, p || seed); return { n: n, pl: pl, next: D.apply(type, n.values, p || seed) }; };

test('ixbrl: reads the current and prior quarter, ignores segments and year-to-date', () => {
  const r = I.summary(fs.readFileSync(__dirname + '/fixtures/sample-10q.htm', 'utf8'));
  const v = {}; r.fields.forEach(x => { v[x.key] = x.value; });
  assert.strictEqual(v.ticker, 'XMPL'); assert.strictEqual(v.form, '10-Q'); assert.strictEqual(v.periodEnd, '2026-09-30');
  assert.strictEqual(+v.revenue, 482300000); assert.strictEqual(+v.revenuePriorYear, 431900000);
  assert.strictEqual(+v.netIncome, 51200000); assert.strictEqual(+v.epsDiluted, 0.63); assert.strictEqual(+v.epsPriorYear, 0.55);
  assert.strictEqual(+v.cash, 218400000); assert.strictEqual(+v.debt, 150000000);
});
test('ixbrl: plain text and non-filings are not claimed', () => {
  assert.strictEqual(I.detect('Dear partner, a capital call'), false);
  assert.strictEqual(I.summary('<html><body>no tags</body></html>'), null);
});
test('ixbrl: negative sign, dash as zero, scale and comma decimals', () => {
  const html = '<ix:nonNumeric name="dei:DocumentType" contextRef="c">10-Q</ix:nonNumeric><ix:nonNumeric name="dei:DocumentPeriodEndDate" contextRef="c">2026-09-30</ix:nonNumeric>' +
    '<xbrli:context id="c"><xbrli:period><xbrli:startDate>2026-07-01</xbrli:startDate><xbrli:endDate>2026-09-30</xbrli:endDate></xbrli:period></xbrli:context>' +
    '<ix:nonFraction name="us-gaap:NetIncomeLoss" contextRef="c" scale="6" sign="-" format="ixt:num-comma-decimal">1,5</ix:nonFraction>';
  const r = I.summary(html);
  assert.strictEqual(+r.fields.find(x => x.key === 'netIncome').value, -1500000);
  assert.strictEqual(I.dateFromText('June 28, 2025'), '2025-06-28');
  assert.strictEqual(I.dateFromText('soon'), null);
});

test('normalize: money, dates and missing required fields', () => {
  const ok = D.normalize('capital_call', [f('fund', 'Harbor Buyout Partners II'), f('amount', '$45,000.00'), f('dueDate', 'January 15, 2027')]);
  assert.deepStrictEqual(ok.problems, []);
  assert.strictEqual(ok.values.amount, 45000); assert.strictEqual(ok.values.dueDate, '2027-01-15');
  const bad = D.normalize('capital_call', [f('fund', 'X'), f('amount', 'lots')]);
  assert.ok(bad.problems.some(p => /Call amount is not a number/.test(p)));
  assert.ok(bad.problems.some(p => /Due date is missing/.test(p)));
  assert.ok(D.normalize('nope', []).problems.length);
});
test('normalize: never invents a value for an empty field', () => {
  const r = D.normalize('trade_confirmation', [f('ticker', 'AAPL'), f('action', 'Sold'), f('shares', ''), f('price', '225')]);
  assert.ok(r.problems.some(p => /Shares is missing/.test(p)));
  assert.strictEqual(r.values.shares, undefined);
});
test('normalize: bad confidence becomes low', () => {
  const r = D.normalize('capital_call', [{ key: 'fund', value: 'Harbor', quote: 'x', confidence: 'certain' }, f('amount', '1'), f('dueDate', '2027-01-01')]);
  assert.strictEqual(r.evidence[0].confidence, 'low');
});

test('capital call adds a call and does not mutate the input', () => {
  const before = JSON.stringify(seed);
  const r = run('capital_call', [f('fund', 'Harbor Buyout'), f('amount', '45000'), f('dueDate', '2027-01-15')]);
  assert.strictEqual(r.next.pevc.calls.length, seed.pevc.calls.length + 1);
  assert.strictEqual(JSON.stringify(seed), before);
  assert.ok(r.pl.ok && r.pl.changes.length === 2);
  assert.ok(Calc.callsDue(r.next, 90) > Calc.callsDue(seed, 90));
});
test('capital call for an unknown fund is refused', () => {
  const r = D.normalize('capital_call', [f('fund', 'Mystery Fund'), f('amount', '1000'), f('dueDate', '2027-01-15')]);
  const pl = D.plan('capital_call', r.values, seed);
  assert.strictEqual(pl.ok, false); assert.ok(/did not guess/.test(pl.problems[0]));
  assert.strictEqual(D.apply('capital_call', r.values, seed), null);
});
test('appraisal updates one property by city name; ambiguous or unknown is refused', () => {
  const r = run('appraisal', [f('property', 'Miami'), f('value', '$900,000'), f('valuationDate', '2026-11-01')]);
  assert.strictEqual(r.next.realEstate.find(x => x.id === 'miami').value, 900000);
  assert.strictEqual(D.plan('appraisal', D.normalize('appraisal', [f('property', 'Denver'), f('value', '1'), f('valuationDate', '2026-11-01')]).values, seed).ok, false);
});
test('trade: sell reduces shares and cost and adds cash; oversell and unknown ticker refused', () => {
  const r = run('trade_confirmation', [f('ticker', 'aapl'), f('action', 'Sell'), f('shares', '200'), f('price', '225')]);
  const a = r.next.equities.holdings.find(h => h.ticker === 'AAPL');
  assert.strictEqual(a.shares, 800); assert.strictEqual(a.cost, 144000); assert.strictEqual(r.next.cash, seed.cash + 45000);
  const over = D.plan('trade_confirmation', D.normalize('trade_confirmation', [f('ticker', 'AAPL'), f('action', 'sell'), f('shares', '5000'), f('price', '225')]).values, seed);
  assert.strictEqual(over.ok, false);
  const unk = D.plan('trade_confirmation', D.normalize('trade_confirmation', [f('ticker', 'ZZZZ'), f('action', 'buy'), f('shares', '1'), f('price', '1')]).values, seed);
  assert.strictEqual(unk.ok, false);
});
test('trade: buy uses cash and is refused when cash is short', () => {
  const r = run('trade_confirmation', [f('ticker', 'MSFT'), f('action', 'buy'), f('shares', '100'), f('price', '500')]);
  assert.strictEqual(r.next.cash, seed.cash - 50000);
  assert.strictEqual(D.plan('trade_confirmation', D.normalize('trade_confirmation', [f('ticker', 'MSFT'), f('action', 'buy'), f('shares', '1000'), f('price', '500')]).values, seed).ok, false);
});
test('bond call removes a fully called bond and adds proceeds at the redemption price', () => {
  const r = run('bond_call', [f('issuer', 'Apple'), f('parCalled', '100000'), f('redemptionPrice', '100')]);
  assert.strictEqual(r.next.bonds.length, 2); assert.strictEqual(r.next.cash, seed.cash + 100000);
  const part = run('bond_call', [f('issuer', 'State of NY'), f('parCalled', '50000'), f('redemptionPrice', '101')]);
  assert.strictEqual(part.next.bonds.find(b => b.issuer === 'State of NY').par, 100000);
  assert.strictEqual(part.next.cash, seed.cash + 50500);
});
test('sec filing only adds a note: no holdings or cash change', () => {
  const raw = I.summary(fs.readFileSync(__dirname + '/fixtures/sample-10q.htm', 'utf8')).fields;
  const r = run('sec_filing', raw);
  assert.strictEqual(r.next.filings.length, 1); assert.strictEqual(r.next.cash, seed.cash);
  assert.deepStrictEqual(r.next.equities.holdings, seed.equities.holdings);
  assert.ok(/up 11\.7%/.test(r.pl.changes[0].text), r.pl.changes[0].text);
  assert.ok(/not currently held/.test(r.pl.changes[0].text));
});
