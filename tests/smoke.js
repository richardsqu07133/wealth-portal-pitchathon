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

  // MORE_STEPS (later tasks append above this line)

  await browser.close();
  if (errors.length) { console.log('console errors:', errors); failed++; }
  if (failed) { console.log(failed + ' smoke check(s) failed'); process.exit(1); }
  console.log('all smoke checks passed');
})();
