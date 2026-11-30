// Simulated document extraction. Canned results stand in for a real AI model.
// Each doc's apply() is pure: it returns a new portfolio and never mutates its input.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Extraction = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const clone = p => JSON.parse(JSON.stringify(p));

  const DOCS = [
    {
      id: 'capital-call-northbeam', filename: 'capital-call-northbeam.pdf', kind: 'Capital call notice',
      fields: { 'Fund': 'Northbeam Ventures IV', 'Call amount': '$60,000', 'Due date': '2027-01-20', 'Unfunded after call': '$90,000' },
      changes: [
        { tab: 'pevc', text: 'Adds a $60,000 capital call due 2027-01-20 to Northbeam Ventures IV' },
        { tab: 'overview', text: 'Calls due in 90 days rise to $135,000 and a cash shortfall alert appears' }
      ],
      apply: function (p) {
        const n = clone(p);
        n.pevc.calls.push({ fundId: 'northbeam', amount: 60000, due: '2027-01-20' });
        return n;
      }
    },
    {
      id: 'rent-roll-ny-office', filename: 'rent-roll-ny-office.pdf', kind: 'Rent roll',
      fields: { 'Property': 'New York, NY office', 'Rent roll date': '2026-11-15', 'Occupancy': '85%' },
      changes: [
        { tab: 'realestate', text: 'New York office occupancy changes from 78% to 85%' },
        { tab: 'overview', text: 'The low-occupancy alert clears' }
      ],
      apply: function (p) {
        const n = clone(p);
        n.realEstate.find(r => r.id === 'newyork').occupancy = 85;
        return n;
      }
    },
    {
      id: 'bond-statement-treasury', filename: 'bond-statement-treasury.pdf', kind: 'Custodian bond statement',
      fields: { 'Security': 'US Treasury 4.00% 2031-05-15', 'Statement date': '2026-11-27', 'Price': '99.5' },
      changes: [
        { tab: 'bonds', text: 'Treasury price changes from 99.2 to 99.5, adding $600 of value' },
        { tab: 'overview', text: 'Total portfolio becomes $4,000,600' }
      ],
      apply: function (p) {
        const n = clone(p);
        n.bonds.find(b => b.type === 'Treasury').price = 99.5;
        return n;
      }
    },
    {
      id: 'distribution-notice-apex', filename: 'distribution-notice-apex.pdf', kind: 'Distribution notice',
      fields: { 'Fund': 'Apex Growth Fund III', 'Distribution': '$40,000', 'Payment date': '2026-11-20', 'Type': 'Return of capital' },
      changes: [
        { tab: 'pevc', text: 'Apex distributions rise from $60,000 to $100,000 (DPI 0.15x to 0.25x) and its NAV falls by $40,000' },
        { tab: 'overview', text: 'Cash rises from $100,000 to $140,000; the total stays $4,000,000' }
      ],
      apply: function (p) {
        const n = clone(p), f = n.pevc.funds.find(x => x.id === 'apex');
        f.distributions += 40000; f.nav -= 40000; n.cash += 40000;
        return n;
      }
    },
    {
      id: 'nav-statement-harbor', filename: 'nav-statement-harbor.pdf', kind: 'Quarterly NAV statement',
      fields: { 'Fund': 'Harbor Buyout Partners II', 'Quarter end': '2026-09-30', 'Capital account balance (NAV)': '$318,000', 'Received': '2026-11-25 (56 days late)' },
      changes: [
        { tab: 'pevc', text: 'Harbor NAV rises from $305,650 to $318,000' },
        { tab: 'overview', text: 'Total portfolio becomes $4,012,350' }
      ],
      apply: function (p) {
        const n = clone(p);
        n.pevc.funds.find(x => x.id === 'harbor').nav = 318000;
        return n;
      }
    },
    {
      id: 'mortgage-statement-boston', filename: 'mortgage-statement-boston.pdf', kind: 'Mortgage statement',
      fields: { 'Property': 'Boston, MA multifamily', 'Statement date': '2026-11-01', 'Outstanding principal': '$480,000', 'Interest rate': '5.25%' },
      changes: [
        { tab: 'realestate', text: 'Boston outstanding debt falls from $500,000 to $480,000' },
        { tab: 'overview', text: 'Real estate net equity rises by $20,000 to $1,320,000' }
      ],
      apply: function (p) {
        const n = clone(p);
        n.realEstate.find(r => r.id === 'boston').debt = 480000;
        return n;
      }
    },
    {
      id: 'appraisal-newyork-office', filename: 'appraisal-newyork-office.pdf', kind: 'Property appraisal',
      fields: { 'Property': 'New York, NY office', 'Appraised value': '$1,800,000', 'Valuation date': '2026-10-31', 'Appraiser': 'Fictional Valuation Group' },
      changes: [
        { tab: 'realestate', text: 'New York office value falls from $2,000,000 to $1,800,000, valued 2026-10-31, and the stale tag clears' },
        { tab: 'overview', text: 'The out-of-date appraisal alert clears; real estate net equity falls by $50,000' }
      ],
      apply: function (p) {
        const n = clone(p), r = n.realEstate.find(x => x.id === 'newyork');
        r.value = 1800000; r.valuationDate = '2026-10-31'; r.capRate = 7.8;
        return n;
      }
    },
    {
      id: 'custodian-statement-equities', filename: 'custodian-statement-equities.pdf', kind: 'Custodian equity statement',
      fields: { 'Statement date': '2026-11-27', 'AAPL close': '$230', 'NVDA close': '$130', 'Positions': '9' },
      changes: [
        { tab: 'equities', text: 'AAPL price rises from $225 to $230 and NVDA from $125 to $130' },
        { tab: 'overview', text: 'Equity value rises by $9,000 to $1,259,000; total becomes $4,009,000' }
      ],
      apply: function (p) {
        const n = clone(p), px = (t, v) => { n.equities.holdings.find(h => h.ticker === t).price = v; };
        px('AAPL', 230); px('NVDA', 130);
        return n;
      }
    },
    {
      id: 'bond-call-notice-apple', filename: 'bond-call-notice-apple.pdf', kind: 'Bond call notice',
      fields: { 'Security': 'Apple Inc. 3.45% 2029-02-09', 'Redemption price': '100.0', 'Redemption date': '2026-12-15', 'Par called': '$100,000' },
      changes: [
        { tab: 'bonds', text: 'The Apple bond is called and removed; $100,000 of proceeds moves to cash' },
        { tab: 'overview', text: 'Bonds fall to about 8.9% of the portfolio, further under target; cash rises to $200,000' }
      ],
      apply: function (p) {
        const n = clone(p);
        n.bonds = n.bonds.filter(b => b.issuer !== 'Apple Inc.');
        n.cash += 100000;
        return n;
      }
    }
  ];

  function approve(p, docId) {
    const doc = DOCS.find(d => d.id === docId);
    if (!doc || (p.appliedDocs || []).indexOf(docId) >= 0) return { portfolio: p, applied: false };
    const next = doc.apply(p);
    next.appliedDocs = (p.appliedDocs || []).concat(docId);
    return { portfolio: next, applied: true };
  }

  return { DOCS: DOCS, approve: approve };
});
