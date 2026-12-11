// Simulated document extraction. Canned results stand in for a real AI model.
// One sample document per asset class. Each apply() is pure: it returns a new
// portfolio and never mutates its input.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Extraction = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const clone = p => JSON.parse(JSON.stringify(p));

  const DOCS = [
    {
      id: 'trade-confirmation-aapl-trim', filename: 'trade-confirmation-aapl-trim.pdf', kind: 'Equities: trade confirmation',
      fields: { 'Action': 'Sell 200 shares AAPL', 'Price': '$225.00', 'Proceeds': '$45,000', 'Trade date': '2026-11-27' },
      changes: [
        { tab: 'equities', text: 'AAPL falls from 1,000 to 800 shares, so it drops below 15% of equity and its concentration alert clears' },
        { tab: 'overview', text: 'Equities fall by $45,000 and cash rises from $100,000 to $145,000; the total stays $4,000,000' }
      ],
      apply: function (p) {
        const n = clone(p), h = n.equities.holdings.find(x => x.ticker === 'AAPL');
        h.cost = h.cost * 800 / 1000; h.shares = 800; n.cash += 45000;
        return n;
      }
    },
    {
      id: 'bond-call-notice-apple', filename: 'bond-call-notice-apple.pdf', kind: 'Bonds: call notice',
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
    },
    {
      id: 'appraisal-newyork-office', filename: 'appraisal-newyork-office.pdf', kind: 'Real estate: property appraisal',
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
      id: 'capital-call-northbeam', filename: 'capital-call-northbeam.pdf', kind: 'Private investments: capital call notice',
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
    }
  ];

  // Documents the advisor uploaded this session (analyzed by tags or by AI). Kept in memory only.
  const UPLOADED = [];
  function register(doc) { if (!UPLOADED.some(d => d.id === doc.id)) UPLOADED.push(doc); return doc; }
  function find(id) { return DOCS.concat(UPLOADED).find(d => d.id === id); }

  function approve(p, docId) {
    const doc = find(docId);
    if (!doc || (p.appliedDocs || []).indexOf(docId) >= 0) return { portfolio: p, applied: false };
    const next = doc.apply(p);
    if (!next) return { portfolio: p, applied: false };
    next.appliedDocs = (p.appliedDocs || []).concat(docId);
    return { portfolio: next, applied: true };
  }

  return { DOCS: DOCS, UPLOADED: UPLOADED, register: register, find: find, approve: approve };
});
