/* Fictional client data for the demo. Not real. Illustrative only. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PORTFOLIO = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    client: { name: 'J. Smith' },
    asOf: '2026-11-30',
    // Target mix in percent of total portfolio.
    targets: { equities: 35, bonds: 20, realEstate: 25, pevc: 17.5, cash: 2.5 },
    cash: 100000,
    equities: {
      dayChangePct: 0.8,
      // Illustrative performance; YTD pair comes from the team doc.
      performance: { '1M': { portfolio: 1.1, sp500: 0.9 }, 'YTD': { portfolio: 14, sp500: 12 }, '1Y': { portfolio: 16, sp500: 13 } },
      sectorTargets: { Technology: 30 },
      nextDollar: { amount: 60000, to: ['Health Care', 'Industrials'] },
      holdings: [
        { ticker: 'AAPL', name: 'Apple Inc.', sector: 'Technology', shares: 1000, cost: 180000, price: 225 },
        { ticker: 'MSFT', name: 'Microsoft Corp.', sector: 'Technology', shares: 300, cost: 120000, price: 500 },
        { ticker: 'NVDA', name: 'NVIDIA Corp.', sector: 'Technology', shares: 800, cost: 60000, price: 125 },
        { ticker: 'JNJ', name: 'Johnson & Johnson', sector: 'Health Care', shares: 750, cost: 140000, price: 200, nextEarnings: '2026-12-10' },
        { ticker: 'CAT', name: 'Caterpillar Inc.', sector: 'Industrials', shares: 300, cost: 100000, price: 500 },
        { ticker: 'HON', name: 'Honeywell International', sector: 'Industrials', shares: 500, cost: 90000, price: 200 },
        { ticker: 'JPM', name: 'JPMorgan Chase & Co.', sector: 'Financials', shares: 700, cost: 110000, price: 250 },
        { ticker: 'PG', name: 'Procter & Gamble', sector: 'Staples', shares: 625, cost: 112000, price: 160 },
        { ticker: 'XOM', name: 'Exxon Mobil Corp.', sector: 'Energy', shares: 800, cost: 105000, price: 125 }
      ]
    },
    bonds: [
      { account: 'Taxable', issuer: 'US Treasury', type: 'Treasury', par: 200000, coupon: 4.0, maturity: '2031-05-15', price: 99.2, ytm: 4.15, rating: 'AA+', duration: 4.3 },
      { account: 'IRA', issuer: 'Apple Inc.', type: 'Corporate', par: 100000, coupon: 3.45, maturity: '2029-02-09', price: 97.8, ytm: 4.05, rating: 'AA+', duration: 2.2 },
      { account: 'Trust', issuer: 'State of NY', type: 'Municipal', par: 150000, coupon: 5.0, maturity: '2034-03-01', price: 104.1, ytm: 3.6, rating: 'AA', duration: 6.1 }
    ],
    realEstate: [
      { id: 'boston', address: 'Boston, MA', type: 'Multifamily', ownership: 100, value: 1200000, debt: 500000, noi: 72000, capRate: 6, occupancy: 95, valuationDate: '2026-06-30', loanMaturity: '2031-01-31' },
      { id: 'newyork', address: 'New York, NY', type: 'Office', ownership: 25, value: 2000000, debt: 800000, noi: 140000, capRate: 7, occupancy: 78, valuationDate: '2024-03-01', loanMaturity: '2027-06-30' },
      { id: 'miami', address: 'Miami, FL', type: 'Industrial', ownership: 50, value: 800000, debt: 200000, noi: 48000, capRate: 6, occupancy: 100, valuationDate: '2026-03-31', loanMaturity: '2030-09-30' }
    ],
    pevc: {
      funds: [
        { id: 'apex', name: 'Apex Growth Fund III', strategy: 'Growth', vintage: 2021, commitment: 600000, called: 400000, nav: 412000, distributions: 60000 },
        { id: 'harbor', name: 'Harbor Buyout Partners II', strategy: 'Buyout', vintage: 2020, commitment: 400000, called: 320000, nav: 305650, distributions: 90000 },
        { id: 'northbeam', name: 'Northbeam Ventures IV', strategy: 'Venture', vintage: 2022, commitment: 300000, called: 150000, nav: 180000, distributions: 0 }
      ],
      calls: [
        { fundId: 'apex', amount: 75000, due: '2026-12-28' },
        { fundId: 'harbor', amount: 60000, due: '2027-03-31' },
        { fundId: 'apex', amount: 40000, due: '2027-06-30' }
      ]
    },
    appliedDocs: []
  };
});
