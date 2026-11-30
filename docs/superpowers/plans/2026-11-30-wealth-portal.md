# Unified Wealth Advising Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A no-server, no-network web page showing one fictional client's equities, bonds, real estate and PE/VC in one place, with a next-dollar calculator and a simulated document-upload flow.

**Architecture:** Plain HTML/CSS/JS loaded through classic `<script>` tags. Pure logic (`data.js`, `fmt.js`, `calc.js`, `extraction.js`) uses a UMD wrapper so Node's built-in test runner can test it and browsers can load it from `file://`. Each tab is its own script that pushes `{id, label, render}` onto `window.TABS`; `app.js` loads last, owns state, and re-renders when the portfolio changes.

**Tech Stack:** HTML, CSS, vanilla JS, `node --test` (built in, no dependencies), Playwright (pre-installed) for one smoke script.

**Spec:** `docs/superpowers/specs/2026-11-30-wealth-portal-design.md`

## Global Constraints

- No build step, no npm dependencies, no `fetch`, no ES modules, no CDN or font links: everything must work when `index.html` is opened from `file://` with the network off.
- Client is "J. Smith"; portfolio total is exactly $4,000,000; `asOf` is the fixed string `"2026-11-30"`. Logic never reads the system clock.
- Class ids: `equities`, `bonds`, `realEstate`, `pevc`, `cash`.
- Footer on every screen: "Fictional data. Illustrative only. Not investment advice."
- Extraction is labeled "simulated" wherever it appears.
- One script per tab: `equities.js`, `bonds.js`, `realestate.js`, `pevc.js`.

## Review Focus

1. Calculator amount is 0, negative, NaN or empty: no crash, no splits, UI shows a plain message (Task 2, Task 3).
2. Nothing is underweight: the whole amount (after reserve) is returned as `unallocated`, and the UI says so (Task 2, Task 3).
3. Capital calls due within 90 days exceed the amount: all of it is reserved, none goes to classes (Task 2).
4. Approving the same extracted document twice: the second approval changes nothing (Task 7).
5. Page opened from `file://` offline: zero network requests and zero console errors on every tab (Task 8).

---

## File Structure

```
index.html, styles.css, README.md, package.json   (scripts only)
js/data.js fmt.js calc.js extraction.js            (pure, Node-testable)
js/overview.js equities.js bonds.js realestate.js pevc.js upload.js app.js   (UI)
tests/data.test.js fmt.test.js calc.test.js extraction.test.js smoke.js
```

## Shared Interfaces (all tasks rely on these)

```js
// data.js -> window.PORTFOLIO / module.exports
Portfolio = {
  client: { name: "J. Smith" }, asOf: "2026-11-30",
  targets: { equities:35, bonds:20, realEstate:25, pevc:17.5, cash:2.5 },   // percent
  cash: 100000,
  equities: { holdings: [{ticker,name,sector,shares,cost,price}] },
  bonds: [{account,issuer,type,par,coupon,maturity,price,ytm,rating,duration}],
  realEstate: [{id,address,type,ownership,value,debt,noi,capRate,occupancy,valuationDate,loanMaturity}],
  pevc: { funds: [{id,name,strategy,vintage,commitment,called,nav,distributions}],
          calls: [{fundId,amount,due}] }                                     // due = "YYYY-MM-DD"
}
// fmt.js -> Fmt
Fmt.usd(n:number):string        // 1250000 -> "$1,250,000"
Fmt.usdShort(n:number):string   // 1250000 -> "$1.25M", 750000 -> "$750K"
Fmt.pct(n:number, d=1):string   // 32.5 -> "32.5%"
// calc.js -> Calc
Calc.classValue(p, id):number
Calc.total(p):number
Calc.allocation(p):[{id,label,value,current,target,drift}]      // current/target/drift in percent points
Calc.callsDue(p, days=90):number                                  // sum of pevc.calls due within `days` of p.asOf
Calc.nextDollar(p, amount):{reserved:number, splits:[{id,amount,note:"buy"|"needs a deal"}], unallocated:number, after:[{id,current}]}
Calc.alerts(p):[{kind:"drift"|"concentration"|"occupancy"|"stale-appraisal"|"loan-maturity"|"capital-call"|"tax-loss", severity:"warn"|"info", text:string}]
// extraction.js -> Extraction
Extraction.DOCS:[{id,filename,kind,fields:{[label]:string},apply:(p)=>Portfolio}]   // apply is pure, returns a new portfolio
Extraction.approve(p, docId):{portfolio:Portfolio, applied:boolean}
// UI contract
window.TABS.push({ id:string, label:string, render:(p:Portfolio)=>string /* HTML */ })
App.setPortfolio(p) re-renders the active tab; App.state.portfolio is current.
```

---

### Task 1: Seed data and reconciliation

**Files:** Create `package.json`, `js/data.js`, `tests/data.test.js`.

**Interfaces:** Produces `Portfolio` (above).

- [ ] **Step 1: Write failing tests** in `tests/data.test.js` (`node:test`, `require('../js/data.js')`):
  - `class values sum to exactly 4,000,000`: equities holdings (shares×price) = 1,250,000; bonds (par×price/100) = 452,350; real estate net equity (ownership×(value−debt)) = 1,300,000; cash = 100,000; PE/VC NAV sum = 897,650.
  - `targets sum to 100`.
  - `equity sectors match the team doc`: tech = 38% of equity value, health = 12%, AAPL = 18%.
  - `real estate matches the team doc`: attributable value 2,100,000, attributable debt 800,000, attributable NOI 131,000.
  - `exactly 2 equity positions have cost > value` (tax-loss).
  - `unfunded commitment covers the calls`: Σ(commitment−called) ≥ Σcalls.
- [ ] **Step 2:** `npm test` → FAIL (module missing).
- [ ] **Step 3: Implement `js/data.js`** with a UMD wrapper. Seed values:
  - Equities (value): AAPL 225,000; MSFT 150,000; NVDA 100,000 (Technology); JNJ 150,000 (Health Care); CAT 150,000, HON 100,000 (Industrials); JPM 175,000 (Financials); PG 100,000 (Staples); XOM 100,000 (Energy). Choose shares/price/cost so values hold; two positions (pick PG, XOM) have cost above value.
  - Bonds: the three rows from the team doc (Treasury, Apple, NY muni) with the doc's par, coupon, maturity, price, YTM, rating.
  - Real estate: Boston multifamily (100%, 1.2M, debt 500K, NOI 72K, cap 6%, occ 95%), New York office (25%, 2.0M, debt 800K, NOI 140K, cap 7%, occ 78%, valuationDate `2024-03-01`, loanMaturity `2027-06-30`), Miami industrial (50%, 800K, debt 200K, NOI 48K, cap 6%, occ 100%). Net equity = ownership × (value − debt): 700K, 300K, 300K; attributable NOI = ownership × NOI.
  - PE/VC: three funds with NAVs 412,000 / 305,650 / 180,000; each with commitment, called, distributions chosen so DPI and TVPI are plausible. Calls: 75,000 due `2026-12-28`; 60,000 due `2027-03-31`; 40,000 due `2027-06-30`.
  - Targets as in the Interfaces block.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: seed J. Smith portfolio and reconciliation tests`.

### Task 2: Formatting and calculator

**Files:** Create `js/fmt.js`, `js/calc.js`, `tests/fmt.test.js`, `tests/calc.test.js`.

**Interfaces:** Consumes `Portfolio`. Produces `Fmt` and `Calc` (above).

- [ ] **Step 1: Write failing tests.**
  - `fmt.test.js`: the three examples in the Interfaces block, plus `Fmt.pct(31.25, 2) === "31.25%"`.
  - `calc.test.js` against the seed portfolio:
    - `allocation current/drift`: realEstate current 32.5, drift 7.5; equities 31.25 / −3.75; bonds ≈ 11.31 / ≈ −8.69.
    - `callsDue(p, 90) === 75000`; `callsDue(p, 200) === 175000`.
    - `nextDollar(p, 100000)`: `reserved === 75000`; bonds and equities are the only splits; bonds ≈ 16,667 and equities ≈ 8,333 (±1); `reserved + Σsplits + unallocated === 100000` exactly (whole dollars); no split exceeds that class's dollar gap to target on (total + amount); realEstate and pevc get no split.
    - **(Review Focus 1)** `nextDollar` with amount 0, −5, NaN, undefined returns `reserved 0, splits [], unallocated 0` and does not throw.
    - **(Review Focus 2)** a cloned portfolio with all classes on target returns `splits []` and `unallocated === amount − reserved`.
    - **(Review Focus 3)** amount 50,000 with 75,000 due: `reserved === 50000`, `splits []`.
    - A cloned portfolio where `realEstate` is underweight returns a split with `note "needs a deal"` for it.
    - `alerts(seed)` contains at least one alert of each kind: `drift` (real estate over, bonds under; ±5 pts threshold), `concentration` (AAPL > 15% of equities), `occupancy` (< 80%), `stale-appraisal` (valuation older than 12 months before `asOf`), `loan-maturity` (within 12 months of `asOf`), `capital-call` (due within 90 days), `tax-loss` (2 positions).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implement `Fmt` and `Calc`** (UMD). Rules: reserve = `min(amount, callsDue(p,90))`; gaps use target% × (total + amount) − class value, only for classes with a positive gap, excluding `cash`; split the remainder in proportion to gap, capped at each gap, rounded to whole dollars with the rounding remainder added to the largest split so totals are exact; leftover goes to `unallocated`; reserved dollars count toward `cash` in `after`. Date math uses `p.asOf`, never `Date.now()`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: formatting helpers and next-dollar calculator`.

### Task 3: App shell and Overview

**Files:** Create `index.html`, `styles.css`, `js/app.js`, `js/overview.js`, `tests/smoke.js`.

**Interfaces:** Consumes `Calc`, `Fmt`, `Portfolio`, `window.TABS`. Produces `App` (`state`, `setPortfolio`) and the Overview tab (`id: "overview"`, registered first).

- [ ] **Step 1: Write the failing smoke test** in `tests/smoke.js` (Playwright `chromium.launch()`, open `file://<repo>/index.html`): page text contains "J. Smith" and "$4,000,000"; a tab bar exists; the active tab shows five allocation rows each with current and target %; at least 3 alert lines appear; the footer disclaimer is present. Also: type `100000` in the calculator box and press the button → text shows "Reserved for capital calls" and the Bonds row; type `0` and `abc` → a plain message "Enter an amount above $0", no splits; all on-target case is covered by Task 2 tests plus a message "No underweight class" when `unallocated > 0`.
- [ ] **Step 2:** `node tests/smoke.js` → FAIL.
- [ ] **Step 3: Implement.** `index.html` loads scripts in order: `data, fmt, calc, extraction, overview, equities, bonds, realestate, pevc, upload, app` (missing files are added by later tasks, so list only existing ones now and append as tasks land). `app.js` builds the tab bar from `window.TABS`, keeps `App.state`, re-renders on `setPortfolio`. `overview.js` renders: total, five-row allocation bars (current vs target marker, drift in points), alerts from `Calc.alerts`, and the next-dollar box (amount input default 100000, button, result table showing reserved, splits, unallocated, before/after). Light, clean styling in `styles.css`; no external fonts. Emma may restyle later, so keep colors as CSS variables.
- [ ] **Step 4:** `node tests/smoke.js` → PASS.
- [ ] **Step 5: Commit** `feat: app shell, overview and next-dollar calculator UI`.

### Task 4: Equities and Bonds tabs

**Files:** Create `js/equities.js`, `js/bonds.js`; modify `index.html`, `tests/smoke.js`.

- [ ] **Step 1: Extend smoke test:** clicking "Equities" shows a holdings table (ticker, shares, cost, price, value, gain/loss, % of equity) with 9 rows, a sector mix with Technology 38%, and an alert-style note about AAPL at 18%; clicking "Bonds" shows 3 rows with par, coupon, maturity, price, YTM, rating, and a portfolio-level line for weighted YTM and duration.
- [ ] **Step 2:** run smoke → FAIL.
- [ ] **Step 3: Implement** both tabs as `render(p) => string`, registering via `window.TABS.push`. Weighted YTM uses market value weights.
- [ ] **Step 4:** run smoke → PASS.
- [ ] **Step 5: Commit** `feat: equities and bonds tabs`.

### Task 5: Real Estate tab

**Files:** Create `js/realestate.js`; modify `index.html`, `tests/smoke.js`.

- [ ] **Step 1: Extend smoke test:** the tab shows total attributable value "$2,100,000", debt "$800,000", net equity "$1,300,000", NOI "$131,000", three property rows with occupancy and valuation date, allocation by type Multifamily 53.8% / Office 23.1% / Industrial 23.1%, and the NY office row marked low occupancy.
- [ ] **Step 2:** run smoke → FAIL.
- [ ] **Step 3: Implement** `realestate.js`. Stale valuation dates get a visible "stale" tag using the same 12-month rule as `Calc.alerts`.
- [ ] **Step 4:** run smoke → PASS.
- [ ] **Step 5: Commit** `feat: real estate tab`.

### Task 6: PE/VC tab

**Files:** Create `js/pevc.js`; modify `index.html`, `tests/smoke.js`.

- [ ] **Step 1: Extend smoke test:** the tab shows three fund rows with commitment, called, unfunded, NAV, DPI and TVPI; a "Next 12 months" capital-call list with the $75,000 due 2026-12-28 first; and a plain-English key for Unfunded, DPI, TVPI. DPI = distributions ÷ called; TVPI = (distributions + NAV) ÷ called.
- [ ] **Step 2:** run smoke → FAIL.
- [ ] **Step 3: Implement** `pevc.js`; show a cash-cover line: cash vs calls due in 90 days.
- [ ] **Step 4:** run smoke → PASS.
- [ ] **Step 5: Commit** `feat: PE/VC tab`.

### Task 7: Simulated upload and verify

**Files:** Create `js/extraction.js`, `js/upload.js`, `tests/extraction.test.js`; modify `index.html`, `tests/smoke.js`.

**Interfaces:** Produces `Extraction` (above). Docs: `capital-call-northbeam.pdf` (adds a call of 60,000 due `2027-01-20` from a new or existing fund), `rent-roll-ny-office.pdf` (sets NY office occupancy to 85 and `valuationDate` to `2026-10-31`), `bond-statement-treasury.pdf` (updates the Treasury price to 99.5).

- [ ] **Step 1: Write failing tests.**
  - `extraction.test.js`: after `approve(seed, "capital-call-northbeam")`, `Calc.callsDue(result.portfolio, 90) === 135000` and `applied === true`; the input portfolio is not mutated; **(Review Focus 4)** approving the same id again on the result returns `applied === false` and an identical portfolio; unknown id returns `applied === false`.
  - Smoke: the "Upload" tab lists the three sample docs; selecting one shows a "Simulated extraction" label and its fields; clicking "Approve" updates the Overview so the capital-call alert reflects $135,000 and the PE/VC tab lists the new call; a second click shows "Already applied".
- [ ] **Step 2:** run `npm test` and smoke → FAIL.
- [ ] **Step 3: Implement** `Extraction` with canned `fields` and pure `apply` functions; track applied ids on a `portfolio.appliedDocs` array. `upload.js` renders the tab and calls `App.setPortfolio`.
- [ ] **Step 4:** `npm test` and smoke → PASS.
- [ ] **Step 5: Commit** `feat: simulated document extraction with advisor approval`.

### Task 8: Offline check, README, stage readiness

**Files:** Create `README.md`; modify `tests/smoke.js`.

- [ ] **Step 1: Extend smoke test (Review Focus 5):** for each tab, record `page.on('console')` errors and `page.on('request')`; assert zero console errors and no request whose URL does not start with `file://`; also run at a 1280×720 viewport and check nothing overflows horizontally.
- [ ] **Step 2:** run smoke; fix anything failing (e.g., stray external links or fonts).
- [ ] **Step 3: Write `README.md`:** what it is, how to run (double-click `index.html`; `npm test`; `npm run smoke`), the fixed demo path from the spec (Overview drift → capital-call alert → upload and approve → next dollar), and the roadmap framing (B: database and live feeds; C: real AI extraction).
- [ ] **Step 4:** `npm test && npm run smoke` → all PASS.
- [ ] **Step 5: Commit** `docs: README and offline smoke checks`.
