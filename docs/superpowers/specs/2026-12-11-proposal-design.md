# Proposal tab: design (approved by the user on 2026-12-11)

## Intent
Make "Proposed Portfolio" the main idea. An advisor pulls together everything the client owns, designs a better
mix, and gives the client a clear proposal. Replaces the next-dollar calculator as the portal's headline feature.

## Flow (new first tab, label "Proposal", four steps)
1. **Current**: holdings and mix from the existing data.
2. **Proposed**: starts from `portfolio.targets`; advisor edits percentages (must total 100%); dollar change per class.
3. **Compare**: current vs proposed: expected return, volatility, yield, largest drawdown, share that is hard to sell.
4. **Client proposal**: one printable page: changes, reason for each, plain language.

## Rules
- Front-end only, works offline. Existing tabs, uploads and tests keep working. No calculator box on Overview.
- Return/risk figures are assumptions in one editable file (`js/assumptions.js`), labeled "Illustrative, hypothetical" on screen and in print.
- Real estate and private investments change gradually; increases use new money first. Decreases are never executed on day one.
- Advisor decides: every suggestion is editable. Approved uploads update the proposal (edits are kept in separate state).
- Plain wording; finance terms defined on screen.

## Calls I made
- New-money field defaults to $0.
- "Now" vs "Later": Now = trades that are possible today (new money, proceeds from liquid classes above their goal). Later = the rest, as hard-to-sell holdings are reduced or capital is called.
- Volatility uses a small correlation matrix; drawdown is a weighted average and labeled a rough estimate.
- Hard-to-sell share = real estate + private investments.
