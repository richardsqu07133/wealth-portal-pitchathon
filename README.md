# Unified Wealth Advising Portal (Pitchathon demo)

One screen for an advisor to see a client's equities, bonds, real estate and private investments (PE/VC funds) together,
and to see where the client's mix has drifted from target. All data is fictional (client "J. Smith",
$4,000,000). Illustrative only. Not investment advice.

## Run it

Double-click `index.html`. No server, no install, no internet needed.

```bash
npm test        # logic tests (Node's built-in runner, no dependencies)
npm run smoke   # opens index.html in a headless browser and checks every tab
```

## What is in it

| Tab | What it shows |
|---|---|
| Proposal | Guided 4 steps for the advisor: Current, Proposed (editable mix), Compare, one-page Client proposal to print or save as PDF |
| Overview | Total, mix vs target with drift, and alerts |
| Equities | Holdings, sector mix, concentration and tax-loss notes |
| Bonds | Holdings, weighted yield and duration |
| Real Estate | Ownership-share value, debt, NOI, occupancy, stale appraisals, loan maturities |
| Private Investments | Funds, DPI/TVPI, expected capital calls, cash cover |
| Upload | Simulated document extraction; the advisor approves and the dashboard updates |

## Demo path (about 2 minutes)

0. Proposal tab: step 1 shows what the client owns; step 2, change a percentage (it must total 100%) and see dollar changes; step 3, compare; step 4, print the client proposal. Real estate and private investments change gradually, using new money first.

1. Overview: real estate over target, bonds under, alerts.
2. Private Investments alert: a $75,000 capital call is due in 28 days.
3. Upload: open the Northbeam capital-call PDF, review the extracted fields, approve. Calls due in 90 days
   become $135,000 and cash is now short.
4. Back on Proposal: the approved upload has changed the current mix and the proposal.

**Simulated:** document extraction (4 canned samples), all fictional client data, no live prices. Return, volatility, yield and drawdown figures are illustrative assumptions in `js/assumptions.js` (labeled "Illustrative, hypothetical"); drawdown is a rough weighted estimate. Not investment advice.

## Analyzing your own documents (hybrid)

The Upload tab has a file picker next to the simulated samples.

- **SEC filings (10-Q, 10-K)** are always read on this computer first, in this order: (1) built-in XBRL tags, exact (`samples/sample-10q.htm`, fictional); (2) the statement tables of a rendered report page, with each number shown next to the row it came from (`samples/sample-10q-report.html`, fictional). Both work offline with no server and no AI.
- **Everything else** (PDF, scans, text, or a filing page the reader cannot match with certainty) is never sent automatically. The portal says it needs AI and waits for you to click "Send to AI analysis". Then it goes to a small local server that asks Claude to classify the document and extract its fields:

```bash
ANTHROPIC_API_KEY=your-key npm run analyze
```

Then open `index.html` as usual. Try `samples/sample-capital-call.txt` (fictional). The key stays on the server and never reaches the browser. The server only accepts calls from a local file or localhost page, and the file is sent to Claude, so use fictional or test documents only. Set `ANALYZE_MODEL` to pick a different model.

Every result shows the value, the quote it came from and a confidence level, and nothing changes until the advisor approves. Unknown documents, unknown funds, properties or tickers, and incomplete fields cannot be approved. Supported types live in `js/doctypes.js`; add one entry there to support a new document type. SEC filings only add a note on the Equities tab.

## Roadmap

- **Phase B:** database, live equity and bond price feeds with saved-price fallback.
- **Phase C:** real AI extraction of PDFs (capital calls, rent rolls, K-1s), still approved by the advisor.

## Files

`js/ixbrl.js` filing-tag reader · `js/statements.js` statement-table reader · `js/doctypes.js` document types and effects · `js/analyze.js` routing · `server/analyze.js` local Claude server · `js/assumptions.js` editable return/risk assumptions · `js/volatility.js` volatility calculator (stocks, bonds, real estate, portfolio; decimals, not percents) · `js/proposal.js` proposal math · `js/proposaltab.js` the Proposal tab · `js/data.js` fake data · `js/calc.js` allocation, next-dollar and alerts · `js/fmt.js` number formats ·
`js/extraction.js` simulated extraction · one script per tab (`equities.js`, `bonds.js`, `realestate.js`,
`pevc.js`, `upload.js`, `overview.js`) · `js/app.js` shell. Design: `docs/superpowers/specs/`.
