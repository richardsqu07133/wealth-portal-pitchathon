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
  await step('equities tab follows the doc mockup', async () => {
    await tab('equities');
    const t = await text();
    for (const v of ['Client: J. Smith', 'Equity value: $1.25M', 'Day: +0.8%', 'Cash: $100K']) assert.ok(t.includes(v), 'strip ' + v);
    assert.strictEqual(await page.locator('#view tbody tr.holding').count(), 9);
    for (const h of ['Ticker', 'Shares', 'Cost', 'Price', 'Value', 'Gain/Loss', '% of equity']) assert.ok(t.toLowerCase().includes(h.toLowerCase()), 'header ' + h);
    assert.ok(/Technology[\s\S]{0,60}38%[\s\S]{0,30}target 30%/.test(t), 'tech 38% (target 30%)');
    assert.ok(t.includes('Performance vs S&P 500'));
    for (const p of ['1M', 'YTD', '1Y']) assert.ok(t.includes(p), 'period ' + p);
    assert.ok(t.includes('Portfolio +14%') && t.includes('S&P +12%'), 'YTD performance');
    assert.ok(/Next dollar:[^\n]*Technology[^\n]*\$60K[^\n]*Health Care and Industrials/.test(t), 'next dollar line');
    for (const a of ['AAPL is 18% of equity', 'JNJ earnings Dec 10', '2 positions have losses to harvest']) assert.ok(t.includes(a), 'alert ' + a);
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
  await step('real estate tab follows the doc mockup', async () => {
    await tab('realestate');
    const t = await text();
    for (const v of ['Client: J. Smith', 'Total attributable property value: $2.1M', 'Total attributable debt: $800K', 'Net real estate equity: $1.3M', 'Annual attributable NOI: $131K']) assert.ok(t.includes(v), 'missing ' + v);
    assert.strictEqual(await page.locator('#view th.prop-col').count(), 3);
    for (const v of ['Outstanding property debt', 'Client net equity', '$1,200,000', '$2,000,000', '$800,000', '2024-03-01']) assert.ok(t.includes(v), 'table ' + v);
    assert.ok(/Multifamily[\s\S]{0,40}53\.8%/.test(t) && /Office[\s\S]{0,40}23\.1%/.test(t) && /Industrial[\s\S]{0,40}23\.1%/.test(t), 'type mix');
    for (const v of ['Total client portfolio: $4M', 'Current real estate allocation: 32.5%', 'Target real estate allocation: 25%', 'Allocation drift: +7.5 percentage points']) assert.ok(t.includes(v), 'alloc ' + v);
    assert.ok(t.includes("Next Dollar Recommendation: Real estate is overweight relative to the client's target allocation. The advisor should evaluate underweight asset classes before increasing real estate exposure."));
    for (const a of ["Real estate allocation exceeds the client's target.", 'New York office property has a low occupancy rate of 78%.', 'Upcoming loan maturities may require additional liquidity.', 'Outdated property appraisals should be reviewed.']) assert.ok(t.includes(a), 'alert ' + a);
    assert.strictEqual(await page.locator('#view td.low-occ').count(), 1);
    assert.ok((await page.locator('#view .pill:text-is("stale")').count()) >= 1);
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
  await step('upload tab: lists 4 docs, shows simulated fields, approve updates the portfolio once', async () => {
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
    await tab('upload');
    assert.strictEqual(await page.locator('#view .doc-item').count(), 4);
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

  // ---- Upload clarity: preview, highlight, what changed, jump links ----
  await step('upload: selected doc highlighted, preview says what will change, links jump to the changed tab', async () => {
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
    await tab('upload');
    await page.click('#view .doc-item[data-doc="appraisal-newyork-office"]');
    assert.strictEqual(await page.locator('#view .doc-item.selected').count(), 1);
    let t = await text();
    assert.ok(t.includes('When approved'), 'preview heading');
    assert.ok(t.includes('falls from $2,000,000 to $1,800,000'), 'preview text');
    await page.click('#approve');
    t = await text();
    assert.ok(t.includes('Updated') && t.includes('Go to Real Estate'), 'after-approval summary');
    await page.click('#view [data-goto="realestate"]');
    assert.ok((await page.innerText('#view h1')).includes('Real Estate'));
    assert.ok((await text()).includes('$1,800,000'));
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
  });

  // ---- All sample documents: approve every one, every tab still renders ----
  await step('approving all four documents leaves every tab rendering', async () => {
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
    await tab('upload');
    const ids = await page.locator('#view .doc-item').evaluateAll(els => els.map(e => e.getAttribute('data-doc')));
    assert.strictEqual(ids.length, 4);
    for (const id of ids) {
      await tab('upload');
      await page.click('#view .doc-item[data-doc="' + id + '"]');
      await page.click('#approve');
      assert.ok((await text()).includes('Already applied'), id);
    }
    assert.strictEqual(await page.evaluate(() => App.state.portfolio.appliedDocs.length), 4);
    for (const t of ['overview', 'equities', 'bonds', 'realestate', 'pevc']) {
      await tab(t);
      assert.ok((await page.innerText('#view h1')).length > 0, t);
      assert.ok(!(await text()).includes('NaN') && !(await text()).includes('undefined'), t + ' has NaN/undefined');
    }
    await tab('bonds');
    assert.strictEqual(await page.locator('#view tbody tr.bond').count(), 2);
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
  });

  // ---- Equities documents have a visible effect ----
  await step('equities trade documents change the Equities and Overview tabs', async () => {
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
    await tab('upload');
    await page.click('#view .doc-item[data-doc="trade-confirmation-aapl-trim"]');
    assert.ok((await text()).includes('Go to Equities'));
    await page.click('#approve');
    await page.click('#view [data-goto="equities"]');
    let t = await text();
    assert.ok(t.includes('Equity value: $1.21M') || t.includes('Equity value: $1.2M'), 'equity value strip');
    assert.ok(!t.includes('AAPL is'), 'AAPL concentration alert should clear');
    assert.ok((await page.locator('#view tr.holding').first().innerText()).includes('800'), 'AAPL shares');
    await tab('overview');
    assert.ok((await text()).includes('$145,000'), 'cash on overview');
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
  });

  // ---- Plain-language naming: "Private Investments", never "PE/VC" ----
  await step('private investments tab is named in plain words everywhere', async () => {
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
    const labels = await page.locator('[data-tab]').evaluateAll(els => els.map(e => e.textContent.trim()));
    assert.ok(labels.includes('Private Investments'), 'tab label, got ' + labels.join(', '));
    await tab('pevc');
    assert.ok((await page.innerText('#view h1')).includes('Private Investments'));
    for (const id of ['overview', 'equities', 'bonds', 'realestate', 'pevc', 'upload']) {
      await tab(id);
      assert.ok(!(await text()).includes('PE/VC'), 'PE/VC still shown on ' + id);
    }
    await tab('upload');
    await page.click('#view .doc-item[data-doc="capital-call-northbeam"]');
    await page.click('#approve');
    assert.ok((await page.innerText('#view')).includes('Go to Private Investments'));
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
  });

  // MORE_STEPS (later tasks append above this line)

  await browser.close();
  if (errors.length) { console.log('console errors:', errors); failed++; }
  if (failed) { console.log(failed + ' smoke check(s) failed'); process.exit(1); }
  console.log('all smoke checks passed');
})();
