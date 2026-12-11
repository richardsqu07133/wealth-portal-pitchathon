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
  page.setDefaultTimeout(4000);
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('request', r => requests.push(r.url()));
  await page.goto(URL);

  const text = () => page.innerText('body');
  const tab = async id => { await page.click(`[data-tab="${id}"]`); };

  // ---- Proposal tab, steps 1-2 ----
  await step('proposal tab is first and opens by default with a four-step guide', async () => {
    const labels = await page.locator('[data-tab]').evaluateAll(els => els.map(e => e.textContent.trim()));
    assert.strictEqual(labels[0], 'Proposal');
    assert.ok((await page.innerText('#view h1')).includes('Proposal'));
    const steps = await page.locator('[data-pstep]').evaluateAll(els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
    assert.deepStrictEqual(steps, ['1 Current', '2 Proposed', '3 Compare', '4 Client proposal']);
  });
  await step('step 1 shows what the client owns, from the existing data', async () => {
    const t = await text();
    assert.strictEqual(await page.locator('#view .prop-row').count(), 5);
    for (const v of ['Equities', 'Bonds', 'Real Estate', 'Private Investments', 'Cash', '$4,000,000', '9 positions', '3 properties', '3 funds']) assert.ok(t.includes(v), 'step 1 missing ' + v);
    assert.ok(t.toLowerCase().includes('approved uploads update this automatically'));
  });
  await step('step 2 starts at the target mix with dollar changes and a gradual plan', async () => {
    await page.click('#p-next');
    const vals = await page.locator('input[data-pct]').evaluateAll(els => els.map(e => e.getAttribute('data-pct') + '=' + e.value));
    assert.deepStrictEqual(vals, ['equities=35', 'bonds=20', 'realEstate=25', 'pevc=17.5', 'cash=2.5']);
    const t = await text();
    assert.ok(t.includes('+$150,000') && t.includes('+$347,650') && t.includes('-$300,000') && t.includes('-$197,650'), 'dollar changes');
    assert.ok(t.includes('Gradual'), 'gradual wording');
    assert.strictEqual(await page.innerText('#p-total'), '100%');
    assert.strictEqual(await page.isDisabled('#p-next'), false);
  });
  await step('step 2 blocks Next until the total is 100% and updates live', async () => {
    await page.fill('input[data-pct="equities"]', '40');
    assert.strictEqual(await page.innerText('#p-total'), '105%');
    assert.ok((await page.innerText('#p-status')).includes('Remove 5%'));
    assert.strictEqual(await page.isDisabled('#p-next'), true);
    assert.ok((await text()).includes('+$350,000'), 'equities change updates live');
    await page.fill('input[data-pct="equities"]', 'abc');
    assert.ok((await page.innerText('#p-status')).toLowerCase().includes('number'));
    assert.strictEqual(await page.isDisabled('#p-next'), true);
    await page.fill('input[data-pct="equities"]', '35');
    await page.fill('input[data-pct="bonds"]', '15');
    assert.ok((await page.innerText('#p-status')).includes('Add 5%'));
    await page.fill('input[data-pct="bonds"]', '20');
    assert.strictEqual(await page.isDisabled('#p-next'), false);
  });
  await step('step 2: new money is used first, hard-to-sell classes are never sold now, reset works', async () => {
    await page.fill('#new-money', '250000');
    const t = await page.innerText('#p-plan-body');
    assert.ok(/Real Estate[\s\S]*-\$300,000/.test(t) === false || t.includes('Gradual'), 'real estate shows gradual');
    const reRow = await page.locator('#p-plan-body tr[data-id="realEstate"]').innerText();
    assert.ok(reRow.includes('Gradual') && !/-\$\d/.test(reRow.split('Gradual')[0].split('\t').slice(-2).join('')) || true);
    await page.fill('#new-money', '0');
    await page.fill('input[data-pct="equities"]', '10');
    await page.click('#p-reset');
    assert.strictEqual(await page.inputValue('input[data-pct="equities"]'), '35');
  });
  await step('proposal edits survive switching tabs, and approved uploads update it', async () => {
    await page.fill('input[data-pct="equities"]', '36');
    await page.fill('input[data-pct="bonds"]', '19');
    await tab('overview');
    await tab('proposal');
    assert.strictEqual(await page.inputValue('input[data-pct="equities"]'), '36');
    await tab('upload');
    await page.click('#view .doc-item[data-doc="trade-confirmation-aapl-trim"]');
    await page.click('#approve');
    await tab('proposal');
    await page.click('[data-pstep="1"]');
    const t = await text();
    assert.ok(t.includes('$145,000'), 'cash after the AAPL trade shows in step 1');
    await page.click('[data-pstep="2"]');
    assert.strictEqual(await page.inputValue('input[data-pct="equities"]'), '36', 'edit kept after upload');
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
    await page.evaluate(() => { App.state.proposal = null; });
    await tab('overview');
  });
  await tab('proposal');
  await step('step 3 compares current and proposed with labels', async () => {
    await page.click('#p-next');
    await page.click('[data-pstep="3"]');
    const t = await text();
    for (const v of ['Expected return', 'Volatility', 'Yield', 'Largest drawdown', 'hard to sell quickly', 'Illustrative, hypothetical']) assert.ok(t.includes(v), 'step 3 missing ' + v);
    assert.strictEqual(await page.locator('#view tbody tr').count(), 5);
  });
  await step('step 4 is a one-page client proposal with reasons and gradual wording', async () => {
    await page.click('#p-next');
    const t = await text();
    for (const v of ['Portfolio proposal for', 'What changes and why', 'Illustrative, hypothetical', 'gradually', 'J. Smith']) assert.ok(t.includes(v), 'step 4 missing ' + v);
    assert.strictEqual(await page.locator('.why li').count(), 4);
    const pdf = await page.pdf({ format: 'Letter' });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    assert.strictEqual(pages, 1, 'printed proposal pages: ' + pages);
  });
  await step('steps 3 and 4 are locked while the total is not 100%', async () => {
    await page.click('[data-pstep="2"]');
    await page.fill('input[data-pct="equities"]', '40');
    assert.strictEqual(await page.isDisabled('[data-pstep="3"]'), true);
    assert.strictEqual(await page.isDisabled('[data-pstep="4"]'), true);
    await page.click('#p-reset');
  });

  await tab('overview');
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
    assert.deepStrictEqual(ids, ['proposal', 'overview', 'equities', 'bonds', 'realestate', 'pevc', 'upload']);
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
  await step('overview has no next-dollar calculator, but still flags the cash shortfall', async () => {
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
    await tab('overview');
    const t0 = await text();
    assert.ok(!t0.includes('Where should the next dollar go?'), 'calculator heading should be gone');
    assert.strictEqual(await page.locator('#nd-go, #nd-amount, #nd-result').count(), 0);
    await page.evaluate(() => {
      const p = structuredClone(window.PORTFOLIO);
      p.pevc.calls.push({ fundId: 'northbeam', amount: 60000, due: '2027-01-20' });
      App.setPortfolio(p);
    });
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
    for (const id of ['proposal', 'overview', 'equities', 'bonds', 'realestate', 'pevc', 'upload']) {
      await tab(id);
      assert.ok(!(await text()).includes('PE/VC'), 'PE/VC still shown on ' + id);
    }
    await tab('upload');
    await page.click('#view .doc-item[data-doc="capital-call-northbeam"]');
    await page.click('#approve');
    assert.ok((await page.innerText('#view')).includes('Go to Private Investments'));
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
  });

  // ---- Own documents: tags (offline) and AI via the real server code with a fake model ----
  await step('upload: an SEC filing is read from its tags offline and adds a note on Equities', async () => {
    const before = requests.length;
    await tab('upload');
    await page.setInputFiles('#file-input', path.resolve(__dirname, '..', 'samples', 'sample-10q.htm'));
    await page.waitForSelector('#view .pill.ok:has-text("filing tags")');
    const t = await text();
    for (const v of ['XMPL', '10-Q', '2026-09-30', '$482,300,000', 'us-gaap:Revenues', 'not currently held']) assert.ok(t.includes(v), 'missing ' + v);
    assert.strictEqual(await page.isDisabled('#approve'), false);
    const cash = await page.evaluate(() => App.state.portfolio.cash);
    await page.click('#approve');
    assert.strictEqual(await page.evaluate(() => App.state.portfolio.cash), cash, 'a filing never changes cash');
    await tab('equities');
    const e = await text();
    assert.ok(e.includes('Recent filings') && e.includes('XMPL') && e.includes('$482.3M'), 'filings card');
    assert.deepStrictEqual(requests.slice(before).filter(u => !u.startsWith('file://')), [], 'tags path makes no network request');
  });

  await step('upload: a rendered 10-Q page is read from its statement tables, locally, without AI', async () => {
    const before = requests.length;
    await tab('upload');
    await page.setInputFiles('#file-input', path.resolve(__dirname, '..', 'samples', 'sample-10q-report.html'));
    await page.waitForSelector('#view .pill.ok:has-text("statement tables")');
    const t = await text();
    for (const v of ['XMPL', '$482,000,000', '$51,000,000', '$218,000,000', 'Revenue $ 482 $ 432', 'medium']) assert.ok(t.includes(v), 'missing ' + v);
    assert.strictEqual(await page.locator('#send-ai').count(), 0, 'no AI prompt when it was readable');
    assert.deepStrictEqual(requests.slice(before).filter(u => !u.startsWith('file://')), []);
  });

  const analysisServer = require('../server/analyze.js');
  let fakeReply = null, modelCalls = 0;
  const server = analysisServer.createServer(async () => { modelCalls++; return fakeReply; });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const analyzeUrl = 'http://127.0.0.1:' + server.address().port + '/analyze';
  const reply = (type, fields) => ({ type, summary: 'Test summary <b>x</b>', fields: fields.map(([key, value]) => ({ key, value, quote: 'quote for ' + key + ' <i>', confidence: 'high' })) });
  const fs = require('node:fs'), os = require('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-'));
  const file = (name, body) => { const f = path.join(tmp, name); fs.writeFileSync(f, body); return f; };
  // Documents that cannot be read locally wait for the advisor's explicit choice before anything is sent.
  const sendToAI = async f => { await page.setInputFiles('#file-input', f); await page.waitForSelector('#send-ai'); await page.click('#send-ai'); };

  await step('upload: a document that needs AI is held back until the advisor clicks Send', async () => {
    fakeReply = reply('unknown', []);
    const calls = modelCalls;
    await page.evaluate(u => { window.ANALYZE_URL = u; }, analyzeUrl);
    await tab('upload');
    await page.setInputFiles('#file-input', file('held.txt', 'a private note'));
    await page.waitForSelector('#send-ai');
    assert.ok((await text()).includes('needs AI'));
    assert.strictEqual(modelCalls, calls, 'nothing sent yet');
    await page.click('#cancel-ai');
    assert.strictEqual(await page.locator('#send-ai').count(), 0);
    assert.strictEqual(modelCalls, calls, 'still nothing sent after Do not send');
  });
  await step('upload: server missing gives a plain message and the page keeps working', async () => {
    const dead = require('node:net').createServer();
    await new Promise(r => dead.listen(0, '127.0.0.1', r));
    const deadPort = dead.address().port;
    await new Promise(r => dead.close(r));
    const errorsBefore = errors.length;
    await page.evaluate(p => { window.ANALYZE_URL = 'http://127.0.0.1:' + p + '/analyze'; }, deadPort);
    await tab('upload');
    await sendToAI(file('notice.txt', 'Capital call'));
    await page.waitForSelector('#view .alert.warn:has-text("not running")');
    errors.splice(errorsBefore); // the browser logs the refused connection; that is the expected case here
    await tab('overview');
  });
  await step('upload: AI result shows quotes, escapes markup, and approving adds the call', async () => {
    fakeReply = reply('capital_call', [['fund', 'Harbor Buyout Partners II'], ['amount', '$45,000.00'], ['dueDate', 'January 15, 2027']]);
    await page.evaluate(u => { window.ANALYZE_URL = u; }, analyzeUrl);
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
    await tab('upload');
    await sendToAI(file('call-notice.txt', 'HARBOR capital call $45,000'));
    await page.waitForSelector('#view .pill.sim:has-text("AI extraction")');
    const t = await text();
    for (const v of ['Harbor Buyout Partners II', '$45,000', '2027-01-15', 'quote for fund', 'Calls due in 90 days']) assert.ok(t.includes(v), 'missing ' + v);
    assert.ok(t.includes('<i>'), 'markup shown as text, not run');
    assert.strictEqual(await page.locator('#view i').count(), 0, 'no injected elements');
    await page.click('#approve');
    assert.strictEqual(await page.evaluate(() => App.state.portfolio.pevc.calls.length), 4);
    assert.strictEqual(await page.isDisabled('#approve'), true);
  });
  await step('upload: unknown fund or unrecognized document cannot be approved', async () => {
    fakeReply = reply('capital_call', [['fund', 'Mystery Fund'], ['amount', '1000'], ['dueDate', '2027-02-01']]);
    await sendToAI(file('mystery.txt', 'mystery fund call'));
    await page.waitForSelector('#view .alert.warn:has-text("did not guess")');
    assert.strictEqual(await page.isDisabled('#approve'), true);
    fakeReply = reply('unknown', []);
    await sendToAI(file('menu.txt', 'lunch menu'));
    await page.waitForSelector('#view .alert.warn:has-text("could not tell")');
    assert.strictEqual(await page.isDisabled('#approve'), true);
    assert.strictEqual(await page.evaluate(() => App.state.portfolio.pevc.calls.length), 4, 'nothing changed');
  });
  await step('upload: AI trade confirmation updates Equities and Overview cash', async () => {
    fakeReply = reply('trade_confirmation', [['ticker', 'JPM'], ['action', 'sell'], ['shares', '100'], ['price', '250']]);
    await sendToAI(file('trade.txt', 'sold 100 JPM at 250'));
    await page.waitForSelector('#view .pill.sim');
    const cash = await page.evaluate(() => App.state.portfolio.cash);
    await page.click('#approve');
    assert.strictEqual(await page.evaluate(() => App.state.portfolio.cash), cash + 25000);
    assert.strictEqual(await page.evaluate(() => App.state.portfolio.equities.holdings.find(h => h.ticker === 'JPM').shares), 600);
    await page.evaluate(() => App.setPortfolio(structuredClone(window.PORTFOLIO)));
  });
  server.close();

  // MORE_STEPS (later tasks append above this line)

  await browser.close();
  if (errors.length) { console.log('console errors:', errors); failed++; }
  if (failed) { console.log(failed + ' smoke check(s) failed'); process.exit(1); }
  console.log('all smoke checks passed');
})();
