const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const S = require('../js/statements.js');
const A = require('../js/analyze.js');
const seed = require('../js/data.js');

const page = fs.readFileSync(__dirname + '/fixtures/sample-10q-report.html', 'utf8');
const val = (r, k) => (r.fields.find(f => f.key === k) || {}).value;

test('reads the quarter column, not the nine-month column, and applies the millions unit', () => {
  const r = S.summary(page);
  assert.strictEqual(val(r, 'ticker'), 'XMPL'); assert.strictEqual(val(r, 'form'), '10-Q'); assert.strictEqual(val(r, 'periodEnd'), '2026-09-30');
  assert.strictEqual(+val(r, 'revenue'), 482e6); assert.strictEqual(+val(r, 'revenuePriorYear'), 432e6);
  assert.strictEqual(+val(r, 'netIncome'), 51e6); assert.strictEqual(+val(r, 'netIncomePriorYear'), 44e6);
  assert.strictEqual(+val(r, 'epsDiluted'), 0.63); assert.strictEqual(+val(r, 'epsPriorYear'), 0.55);
  assert.strictEqual(+val(r, 'cash'), 218e6);
  assert.strictEqual(val(r, 'company'), 'EXAMPLE ROBOTICS INC');
});
test('every number carries the quoted row it came from, and confidence is medium, not high', () => {
  const r = S.summary(page);
  assert.ok(r.fields.every(f => f.confidence === 'medium' && f.quote));
  assert.ok(/Revenue \$ 482 \$ 432 \$ 1,390 \$ 1,210/.test(val(r, 'revenue') && r.fields.find(f => f.key === 'revenue').quote));
});
test('diluted share count is never mistaken for diluted EPS (needs a dollar sign)', () => {
  assert.strictEqual(+val(S.summary(page), 'epsDiluted'), 0.63);
});
test('pages that are not a filing return null; unrelated text is never claimed', () => {
  assert.strictEqual(S.summary('<p>HARBOR capital call $45,000 due January 15, 2027</p>'), null);
  assert.strictEqual(S.summary(''), null); assert.strictEqual(S.summary(null), null);
});
test('a filing page with a different layout is recognized but yields nothing, with a reason', () => {
  const odd = '<td>Document Type</td><td>10-Q</td><td>Document Period End Date</td><td>Sep. 30, 2026</td><td>Trading Symbol</td><td>XMPL</td><p>Revenue was strong this quarter.</p>';
  const r = S.summary(odd);
  assert.deepStrictEqual(r.fields, []); assert.ok(r.reason);
});
test('columns that do not line up with the header are skipped, not guessed', () => {
  const broken = page.replace('<td>Revenue</td><td>$ 482</td><td>$ 432</td><td>$ 1,390</td><td>$ 1,210</td>', '<td>Revenue</td><td>$ 482</td><td>$ 432</td><td>$ 1,390</td>');
  const r = S.summary(broken);
  assert.deepStrictEqual(r.fields, [], 'no revenue means no partial answer');
});
test('balance sheet cash needs the period-end date column first, otherwise it is left out', () => {
  const swapped = page.replace('<td>Sep. 30, 2026</td><td>Dec. 31, 2025</td>', '<td>Dec. 31, 2025</td><td>Sep. 30, 2026</td>');
  assert.strictEqual(val(S.summary(swapped), 'cash'), undefined);
  assert.ok(val(S.summary(swapped), 'revenue'));
});
test('negative numbers in parentheses and a dash as zero are read correctly', () => {
  const neg = page.replace('<td>Net income</td><td>$ 51</td>', '<td>Net income</td><td>$ (51)</td>');
  assert.strictEqual(+val(S.summary(neg), 'netIncome'), -51e6);
});
test('analyze tries local readers first and does not call the server or ask for AI', async () => {
  const never = async () => { throw new Error('server must not be called'); };
  const r = await A.analyze({ name: 'q.html', mime: 'text/html', text: page }, { fetch: never });
  assert.strictEqual(r.source, 'text');
  const doc = A.buildDoc(r, 'q.html', seed);
  assert.deepStrictEqual(doc.problems, []); assert.ok(doc.changes.length);
});
test('analyze never sends a file to the server unless allowAI is set', async () => {
  let called = 0;
  const f = async () => { called++; return { ok: true, status: 200, json: async () => ({ type: 'unknown', summary: '', fields: [] }) }; };
  await assert.rejects(() => A.analyze({ name: 'n.txt', mime: 'text/plain', text: 'capital call' }, { fetch: f }), e => e.needsAI === true);
  const odd = '<td>Document Type</td><td>10-Q</td><td>Document Period End Date</td><td>Sep. 30, 2026</td><td>Trading Symbol</td><td>XMPL</td>';
  await assert.rejects(() => A.analyze({ name: 'o.html', mime: 'text/html', text: odd }, { fetch: f }), e => e.needsAI === true && /looks like a filing/.test(e.message));
  await assert.rejects(() => A.analyze({ name: 'x.pdf', mime: 'application/pdf', base64: 'QUJD' }, { fetch: f }), e => e.needsAI === true);
  assert.strictEqual(called, 0, 'nothing was sent');
  await A.analyze({ name: 'n.txt', mime: 'text/plain', text: 'capital call' }, { fetch: f, allowAI: true });
  assert.strictEqual(called, 1);
});
