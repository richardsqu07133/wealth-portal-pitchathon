// Browser smoke test. Opens index.html from file:// with Playwright. Run: npm run smoke
const { chromium } = require('playwright');
const path = require('path');
const assert = require('node:assert');

const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
const errors = [];
const requests = [];
let failed = 0;

async function step(name, fn) {
  try { await fn(); console.log('ok   - ' + name); }
  catch (e) { failed++; console.log('FAIL - ' + name + '\n       ' + String(e.message).split('\n')[0]); }
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('request', r => requests.push(r.url()));
  await page.goto(URL);

  const text = () => page.innerText('body');
  const tab = async id => { await page.click(`[data-tab="${id}"]`); };

  // ---- Task 3: shell, overview, calculator ----
  await step('overview shows client, total and footer disclaimer', async () => {
    const t = await text();
    assert.ok(t.includes('J. Smith'));
    assert.ok(t.includes('$4,000,000'));
    assert.ok(t.includes('Fictional data. Illustrative only. Not investment advice.'));
  });
  await step('overview has a tab bar and five allocation rows with current and target', async () => {
    assert.ok((await page.locator('[data-tab]').count()) >= 1);
    const rows = page.locator('.alloc-row');
    assert.strictEqual(await rows.count(), 5);
    const first = await rows.first().innerText();
    assert.ok(/%/.test(first) && /target/i.test(first));
  });
  await step('overview lists at least 3 alerts', async () => {
    assert.ok((await page.locator('.alert').count()) >= 3);
  });
  await step('calculator: $100,000 reserves capital calls and recommends bonds', async () => {
    await page.fill('#nd-amount', '100000');
    await page.click('#nd-go');
    const t = await page.innerText('#nd-result');
    assert.ok(t.includes('Reserved for capital calls'));
    assert.ok(t.includes('$75,000'));
    assert.ok(t.includes('Bonds'));
  });
  await step('calculator: 0 and abc show a plain message, no splits', async () => {
    for (const v of ['0', 'abc', '']) {
      await page.fill('#nd-amount', v);
      await page.click('#nd-go');
      const t = await page.innerText('#nd-result');
      assert.ok(t.includes('Enter an amount above $0'), 'for input "' + v + '": ' + t);
      assert.ok(!t.includes('Bonds'));
    }
  });
  await step('calculator: reports when nothing is underweight', async () => {
    const msg = await page.evaluate(() => {
      const p = structuredClone(window.PORTFOLIO);
      p.targets = { equities: 0, bonds: 0, realEstate: 0, pevc: 0, cash: 100 };
      App.setPortfolio(p);
      document.querySelector('#nd-amount').value = '100000';
      document.querySelector('#nd-go').click();
      return document.querySelector('#nd-result').innerText;
    });
    assert.ok(msg.includes('No underweight class'));
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
  });

  // ---- Task 4: equities and bonds ----
  await step('equities tab: 9 holdings, sector mix, AAPL concentration note', async () => {
    await tab('equities');
    const t = await text();
    assert.strictEqual(await page.locator('#view tbody tr.holding').count(), 9);
    for (const h of ['Ticker', 'Shares', 'Cost', 'Price', 'Value', 'Gain/Loss', '% of equity']) assert.ok(t.toLowerCase().includes(h.toLowerCase()), 'header ' + h);
    assert.ok(/Technology[\s\S]{0,40}38%/.test(t), 'tech 38%');
    assert.ok(t.includes('AAPL is 18% of equities'));
  });
  await step('bonds tab: 3 bonds with terms and weighted yield and duration', async () => {
    await tab('bonds');
    const t = await text();
    assert.strictEqual(await page.locator('#view tbody tr.bond').count(), 3);
    for (const h of ['Par', 'Coupon', 'Maturity', 'Price', 'YTM', 'Rating']) assert.ok(t.toLowerCase().includes(h.toLowerCase()), 'header ' + h);
    assert.ok(t.includes('Weighted YTM'));
    assert.ok(t.includes('Weighted duration'));
  });

  // ---- Task 5: real estate ----
  await step('real estate tab: totals, 3 properties, type mix, low occupancy and stale tags', async () => {
    await tab('realestate');
    const t = await text();
    for (const v of ['$2,100,000', '$800,000', '$1,300,000', '$131,000']) assert.ok(t.includes(v), 'missing ' + v);
    assert.strictEqual(await page.locator('#view tr.property').count(), 3);
    assert.ok(/Multifamily[\s\S]{0,40}53\.8%/.test(t), 'multifamily 53.8%');
    assert.ok(/Office[\s\S]{0,40}23\.1%/.test(t), 'office 23.1%');
    assert.ok(/Industrial[\s\S]{0,40}23\.1%/.test(t), 'industrial 23.1%');
    assert.strictEqual(await page.locator('#view tr.property.low-occ').count(), 1);
    assert.ok((await page.locator('#view .pill:text-is("stale")').count()) >= 1);
    assert.ok(t.includes('2024-03-01'));
  });

  // ---- Task 6: PE/VC ----
  await step('pe/vc tab: funds with DPI/TVPI, next-12-month calls, cash cover, key terms', async () => {
    await tab('pevc');
    const t = await text();
    assert.strictEqual(await page.locator('#view tr.fund').count(), 3);
    for (const h of ['Commitment', 'Called', 'Unfunded', 'NAV', 'DPI', 'TVPI']) assert.ok(t.toLowerCase().includes(h.toLowerCase()), 'header ' + h);
    const apex = await page.locator('#view tr.fund').first().innerText();
    assert.ok(apex.includes('0.15x') && apex.includes('1.18x'), 'apex DPI/TVPI: ' + apex);
    assert.ok(t.includes('Next 12 months'));
    const first = await page.locator('#view .call-row').first().innerText();
    assert.ok(first.includes('$75,000') && first.includes('2026-12-28'), first);
    assert.ok(t.includes('Cash covers'));
    for (const k of ['Unfunded commitment', 'DPI', 'TVPI']) assert.ok(t.includes(k), 'key ' + k);
  });

  // ---- Task 7: simulated upload and verify ----
  await step('upload tab: lists 3 docs, shows simulated fields, approve updates the portfolio once', async () => {
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
    await tab('upload');
    assert.strictEqual(await page.locator('#view .doc-item').count(), 3);
    await page.click('#view .doc-item[data-doc="capital-call-northbeam"]');
    let t = await text();
    assert.ok(t.includes('Simulated extraction'));
    assert.ok(t.includes('$60,000') && t.includes('2027-01-20'));
    await page.click('#approve');
    t = await text();
    assert.ok(t.includes('Already applied'));
    assert.strictEqual(await page.isDisabled('#approve'), true);
    await tab('overview');
    assert.ok((await text()).includes('$135,000'));
    await tab('pevc');
    assert.ok((await text()).includes('2027-01-20'));
    assert.ok((await text()).includes('Cash is short'));
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
  });

  // ---- Task 8: offline and layout (Review Focus 5) ----
  await step('every tab renders offline with no console errors and no network requests', async () => {
    const ids = await page.locator('[data-tab]').evaluateAll(els => els.map(e => e.getAttribute('data-tab')));
    assert.deepStrictEqual(ids, ['overview', 'equities', 'bonds', 'realestate', 'pevc', 'upload']);
    for (const id of ids) {
      await tab(id);
      assert.ok((await page.innerText('#view h1')).length > 0, id + ' has a heading');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 0, id + ' overflows horizontally by ' + overflow);
    }
    const external = requests.filter(u => !u.startsWith('file://'));
    assert.deepStrictEqual(external, [], 'external requests: ' + external.join(', '));
    assert.deepStrictEqual(errors, [], 'console errors');
  });

  // ---- Final-review fixes ----
  await step('calculator: all reserved, Enter key, and tiny or infinite amounts', async () => {
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
    await tab('overview');
    await page.evaluate(() => { document.querySelector('#nd-result').innerHTML = ''; });
    await page.fill('#nd-amount', '250000');
    await page.press('#nd-amount', 'Enter');
    assert.ok((await page.innerText('#nd-result')).includes('Bonds'), 'Enter key should run the calculator');
    for (const v of ['0.4', 'Infinity']) {
      await page.fill('#nd-amount', v);
      await page.click('#nd-go');
      assert.ok((await page.innerText('#nd-result')).includes('Enter an amount above $0'), 'input ' + v);
    }
    await page.evaluate(() => {
      const p = structuredClone(window.PORTFOLIO);
      p.pevc.calls.push({ fundId: 'northbeam', amount: 60000, due: '2027-01-20' });
      App.setPortfolio(p);
    });
    await page.fill('#nd-amount', '100000');
    await page.click('#nd-go');
    const t = await page.innerText('#nd-result');
    assert.ok(t.includes('Reserved for capital calls') && t.includes('nothing left to invest'), t);
    assert.ok((await text()).includes('Cash is short for upcoming capital calls'), 'overview liquidity alert');
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
  });

  // MORE_STEPS (later tasks append above this line)

  await browser.close();
  if (errors.length) { console.log('console errors:', errors); failed++; }
  if (failed) { console.log(failed + ' smoke check(s) failed'); process.exit(1); }
  console.log('all smoke checks passed');
})();
