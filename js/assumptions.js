/* ILLUSTRATIVE, HYPOTHETICAL assumptions for the proposal screens.
 * These are NOT real data or forecasts. Edit the numbers below to try other views.
 *   expectedReturn : average yearly growth, percent
 *   volatility     : how much the value swings in a typical year, percent
 *   yield          : yearly income (interest, dividends, rent), percent
 *   maxDrawdown    : biggest drop from a high in a bad stretch, percent (negative)
 *   illiquid       : true = hard to sell quickly
 *   gradual        : plain-language timing used for hard-to-sell classes
 * correlation: how closely two classes move together (1 = lockstep, 0 = unrelated). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ASSUMPTIONS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    label: 'Illustrative, hypothetical',
    classes: {
      equities:   { expectedReturn: 7.0,  volatility: 16.0, yield: 1.6, maxDrawdown: -35, illiquid: false },
      bonds:      { expectedReturn: 4.5,  volatility: 6.0,  yield: 4.2, maxDrawdown: -12, illiquid: false },
      realEstate: { expectedReturn: 6.5,  volatility: 12.0, yield: 4.5, maxDrawdown: -25, illiquid: true, gradual: 'over about 1 to 3 years' },
      pevc:       { expectedReturn: 10.0, volatility: 22.0, yield: 0.5, maxDrawdown: -40, illiquid: true, gradual: 'over about 3 to 5 years' },
      cash:       { expectedReturn: 3.5,  volatility: 0.5,  yield: 3.5, maxDrawdown: 0,   illiquid: false }
    },
    correlation: {
      equities:   { bonds: 0.2, realEstate: 0.6, pevc: 0.8, cash: 0 },
      bonds:      { realEstate: 0.3, pevc: 0.2, cash: 0.1 },
      realEstate: { pevc: 0.6, cash: 0 },
      pevc:       { cash: 0 }
    }
  };
});
