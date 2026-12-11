const test = require('node:test');
const assert = require('node:assert');
const Fmt = require('../js/fmt.js');

test('usd formats with commas', () => assert.strictEqual(Fmt.usd(1250000), '$1,250,000'));
test('usdShort uses M for millions', () => assert.strictEqual(Fmt.usdShort(1250000), '$1.25M'));
test('usdShort uses K for thousands', () => assert.strictEqual(Fmt.usdShort(750000), '$750K'));
test('pct defaults to one decimal', () => assert.strictEqual(Fmt.pct(32.5), '32.5%'));
test('pct accepts decimals argument', () => assert.strictEqual(Fmt.pct(31.25, 2), '31.25%'));
test('usdShort uses B for billions', () => assert.strictEqual(Fmt.usdShort(115844000000), '$115.84B'));
