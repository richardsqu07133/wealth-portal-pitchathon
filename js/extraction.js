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
