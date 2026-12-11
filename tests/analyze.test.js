const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const seed = require('../js/data.js');
const A = require('../js/analyze.js');
const E = require('../js/extraction.js');

const tenq = fs.readFileSync(__dirname + '/fixtures/sample-10q.htm', 'utf8');
const never = async () => { throw new Error('the server must not be called'); };

test('an SEC filing with tags is read locally and never sent to the server', async () => {
  const r = await A.analyze({ name: 'q.htm', mime: 'text/html', text: tenq }, { fetch: never });
  assert.strictEqual(r.source, 'tags'); assert.strictEqual(r.type, 'sec_filing');
  const doc = A.buildDoc(r, 'q.htm', seed);
  assert.deepStrictEqual(doc.problems, []);
  assert.ok(doc.evidence.every(e => e.confidence === 'high'));
  assert.ok(doc.fields['Revenue'].startsWith('$482,300,000'));
});
test('other documents go to the server and come back as a checked doc', async () => {
  let sent;
  const fakeFetch = async (url, o) => { sent = JSON.parse(o.body); return { ok: true, status: 200, json: async () => ({ type: 'capital_call', summary: 's', fields: [
    { key: 'fund', value: 'Harbor Buyout Partners II', quote: 'q', confidence: 'high' }, { key: 'amount', value: '45000', quote: 'q', confidence: 'medium' }, { key: 'dueDate', value: 'January 15, 2027', quote: 'q', confidence: 'high' }] }) }; };
  const r = await A.analyze({ name: 'c.txt', mime: 'text/plain', text: 'a capital call' }, { fetch: fakeFetch, allowAI: true });
  assert.strictEqual(sent.name, 'c.txt'); assert.strictEqual(r.source, 'ai');
  const doc = A.buildDoc(r, 'c.txt', seed);
  assert.deepStrictEqual(doc.problems, []); assert.strictEqual(doc.changes.length, 2);
  E.register(doc);
  const a = E.approve(seed, doc.id);
  assert.ok(a.applied); assert.strictEqual(a.portfolio.pevc.calls.length, 4);
  assert.deepStrictEqual(a.portfolio.appliedDocs, [doc.id]);
  assert.strictEqual(E.approve(a.portfolio, doc.id).applied, false, 'only once');
});
test('a missing server gives a plain message, a server error passes its message on', async () => {
  await assert.rejects(() => A.analyze({ name: 'x.txt', mime: 'text/plain', text: 'hi' }, { allowAI: true, fetch: async () => { throw new TypeError('fetch failed'); } }), /server is not running/);
  await assert.rejects(() => A.analyze({ name: 'x.txt', mime: 'text/plain', text: 'hi' }, { allowAI: true, fetch: async () => ({ ok: false, status: 502, json: async () => ({ error: 'The analysis service failed: boom' }) }) }), /boom/);
});
test('unknown type and incomplete fields block approval and change nothing', () => {
  const u = A.buildDoc({ source: 'ai', type: 'unknown', summary: 'A menu', fields: [] }, 'menu.pdf', seed);
  assert.ok(u.problems.length && u.apply(seed) === null);
  E.register(u); assert.strictEqual(E.approve(seed, u.id).applied, false);
  const partial = A.buildDoc({ source: 'ai', type: 'capital_call', summary: '', fields: [{ key: 'fund', value: 'Harbor Buyout', quote: 'q', confidence: 'high' }] }, 'p.txt', seed);
  assert.ok(partial.problems.some(p => /Call amount is missing/.test(p)));
  assert.strictEqual(partial.changes.length, 0);
});
test('same document gets the same id, so it cannot be applied twice', () => {
  const r = { source: 'ai', type: 'appraisal', summary: '', fields: [{ key: 'property', value: 'Miami', quote: 'q', confidence: 'high' }, { key: 'value', value: '900000', quote: 'q', confidence: 'high' }, { key: 'valuationDate', value: '2026-11-01', quote: 'q', confidence: 'high' }] };
  assert.strictEqual(A.buildDoc(r, 'a.pdf', seed).id, A.buildDoc(r, 'a.pdf', seed).id);
});
