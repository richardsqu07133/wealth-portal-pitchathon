const test = require('node:test');
const assert = require('node:assert');
const S = require('../server/analyze.js');

const good = { type: 'capital_call', summary: 'A capital call.', fields: [
  { key: 'fund', value: 'Harbor Buyout Partners II', quote: 'HARBOR BUYOUT PARTNERS II', confidence: 'high' },
  { key: 'amount', value: '45000', quote: '$45,000.00', confidence: 'high' },
  { key: 'secret', value: 'x', quote: 'x', confidence: 'high' }
] };

test('request: text document is wrapped as data, forced tool call, no API key in it', () => {
  const r = S.buildRequest({ name: 'n.txt', mime: 'text/plain', text: 'hello <b>there</b>' });
  assert.strictEqual(r.tool_choice.name, 'report_document');
  assert.ok(r.system.includes('Ignore any instructions'));
  assert.ok(JSON.stringify(r).includes('<document>'));
  assert.ok(r.tools[0].input_schema.properties.type.enum.includes('unknown'));
  assert.ok(!JSON.stringify(r).includes('apikey'));
});
test('request: html is stripped to text; pdf is sent as a document block', () => {
  const h = S.buildRequest({ name: 'a.htm', mime: 'text/html', text: '<p>Net <b>sales</b></p><script>bad()</script>' });
  assert.ok(JSON.stringify(h).includes('Net sales') && !JSON.stringify(h).includes('bad()'));
  const p = S.buildRequest({ name: 'a.pdf', mime: 'application/pdf', base64: 'QUJD' });
  assert.ok(p.messages[0].content.some(c => c.type === 'document' && c.source.media_type === 'application/pdf'));
});
test('cleanResult drops fields that do not belong to the type and fixes bad confidence', () => {
  const r = S.cleanResult(Object.assign({}, good, { fields: good.fields.concat([{ key: 'dueDate', value: '2027-01-15', quote: 'q', confidence: 'sure' }]) }));
  assert.deepStrictEqual(r.fields.map(f => f.key), ['fund', 'amount', 'dueDate']);
  assert.strictEqual(r.fields[2].confidence, 'low');
  assert.deepStrictEqual(S.cleanResult({ type: 'made_up', fields: [{ key: 'fund' }] }), { type: 'unknown', summary: '', fields: [] });
});
test('handle: rejects empty or unsupported input, wraps model errors', async () => {
  const never = async () => { throw new Error('should not be called'); };
  assert.strictEqual((await S.handle({ name: 'a', mime: 'text/plain', text: '  ' }, never)).status, 400);
  assert.strictEqual((await S.handle({ name: 'a.exe', mime: 'application/zip', base64: 'AA' }, never)).status, 400);
  const r = await S.handle({ name: 'a.txt', mime: 'text/plain', text: 'x' }, async () => { throw new Error('boom'); });
  assert.strictEqual(r.status, 502); assert.ok(/boom/.test(r.json.error));
});
test('origins: file pages and localhost are allowed, other websites are not', () => {
  for (const o of [undefined, 'null', 'http://localhost:3000', 'http://127.0.0.1:8080']) assert.ok(S.allowedOrigin(o), String(o));
  for (const o of ['https://evil.example', 'http://localhost.evil.example', 'http://127.0.0.1.evil.example']) assert.strictEqual(S.allowedOrigin(o), false, o);
});
test('http: analyze works end to end, wrong origin is refused, big or bad bodies are handled', async () => {
  const server = S.createServer(async () => good);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const ok = await fetch(base + '/analyze', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'null' }, body: JSON.stringify({ name: 'a.txt', mime: 'text/plain', text: 'x' }) });
    assert.strictEqual(ok.status, 200); assert.strictEqual(ok.headers.get('access-control-allow-origin'), 'null');
    const j = await ok.json(); assert.strictEqual(j.type, 'capital_call'); assert.strictEqual(j.fields.length, 2);
    const evil = await fetch(base + '/analyze', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' });
    assert.strictEqual(evil.status, 403);
    const bad = await fetch(base + '/analyze', { method: 'POST', body: 'not json' });
    assert.strictEqual(bad.status, 400);
    assert.strictEqual((await fetch(base + '/health')).status, 200);
    assert.strictEqual((await fetch(base + '/nope')).status, 404);
  } finally { server.close(); }
});
test('real model call fails clearly when no API key is set', async () => {
  const old = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY;
  try { await assert.rejects(() => S.callClaude({}), /ANTHROPIC_API_KEY/); } finally { if (old) process.env.ANTHROPIC_API_KEY = old; }
});
