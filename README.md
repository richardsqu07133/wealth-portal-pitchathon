# Unified Wealth Advising Portal (Pitchathon demo)

One screen for an advisor to see a client's equities, bonds, real estate and private investments (PE/VC funds) together,
and to decide where the client's **next dollar** should go. All data is fictional (client "J. Smith",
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
| Overview | Total, mix vs target with drift, alerts, next-dollar calculator |
| Equities | Holdings, sector mix, concentration and tax-loss notes |
| Bonds | Holdings, weighted yield and duration |
| Real Estate | Ownership-share value, debt, NOI, occupancy, stale appraisals, loan maturities |
| Private Investments | Funds, DPI/TVPI, expected capital calls, cash cover |
| Upload | Simulated document extraction; the advisor approves and the dashboard updates |

**Next-dollar rule:** cash for capital calls due within 90 days is set aside first. The rest is split across
underweight classes in proportion to their gaps and never past a class's target. Real estate and private investments are
flagged "needs a deal" because they cannot be bought instantly.

## Demo path (about 90 seconds)

1. Overview: real estate over target, bonds under, alerts.
2. Private Investments alert: a $75,000 capital call is due in 28 days.
3. Upload: open the Northbeam capital-call PDF, review the extracted fields, approve. Calls due in 90 days
   become $135,000 and cash is now short.
4. Overview: run the next-dollar calculator with $250,000. After the approval in step 3, a smaller amount
   can be fully absorbed by the capital-call reserve.

## Roadmap

- **Phase B:** database, live equity and bond price feeds with saved-price fallback.
- **Phase C:** real AI extraction of PDFs (capital calls, rent rolls, K-1s), still approved by the advisor.

## Files

`js/data.js` fake data · `js/calc.js` allocation, next-dollar and alerts · `js/fmt.js` number formats ·
`js/extraction.js` simulated extraction · one script per tab (`equities.js`, `bonds.js`, `realestate.js`,
`pevc.js`, `upload.js`, `overview.js`) · `js/app.js` shell. Design: `docs/superpowers/specs/`.
