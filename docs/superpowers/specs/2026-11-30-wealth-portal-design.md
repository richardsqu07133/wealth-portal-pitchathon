# Unified Wealth Advising Portal: Design (front-end demo)

Date: 2026-11-30. Status: draft, awaiting approval.

## Intent and why

Wealth advisors juggle 5 to 10 disconnected tools and re-type data by hand. Clients who hold
equities, bonds, real estate and PE/VC are hit hardest because each reports differently.
This is a **live demo for the OIM Pitchathon (Dec 2 or Dec 7, 5-minute pitch + 5-minute Q&A)** and
the **first stage of a working prototype**. It must show, in one screen, all four asset
classes for one client and answer: **"where should the client's next dollar go?"**

The pitched technology is a centralized dashboard plus AI document extraction and automated
portfolio analysis. The process change is: advisor uploads documents, AI extracts, advisor
verifies, dashboard updates, system flags drift and liquidity risk, advisor decides.

User: the **advisor** (not the client). Hypothetical customer: Morgan Stanley Private Wealth
Management. PE/VC data layer comparable: Canoe Intelligence. Neither is a partner.

## Goals

1. One **Overview** screen: total portfolio, current vs target mix per asset class, drift, alerts, next-dollar recommendation.
2. Four **asset tabs** (Equities, Bonds, Real Estate, PE/VC) matching the team's field lists.
3. A **next-dollar calculator**: advisor enters an amount; the portal shows where it goes and the before/after mix.
4. A **simulated upload-and-verify flow**: pick a sample capital-call PDF, see extracted fields, advisor approves, the portfolio and alerts update. Clearly labeled "simulated extraction".
5. Works with **no internet and no server**, so it cannot fail on stage.

## Non-goals

- No database, backend, login, or real client data.
- No live price feeds and no real AI extraction (shown as roadmap in the pitch).
- No client-facing view. No tax or investment advice.

## Anti-goals (failure even if it "works")

- Numbers that do not add up across tabs (the team's three sections must reconcile to one client).
- Anything that needs the network to render.
- A UI so dense the presenter has to read it. Each screen must be explainable in about 20 seconds.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Front-end only: static page, data in a JS file | Fastest, cannot fail on stage; no persistence or real feeds |
| B | Full app with database and live equity API | Real prototype, but more time and a live API can break mid-demo |
| C | B plus real AI PDF extraction | Biggest wow, highest risk and time cost |

Chosen by the user: **A**. B and C are the roadmap and should be presented as "next phases".

## Decisions (the user's)

- Front-end only.
- Audience is judges (live demo) and the team (prototype base).
- Advisor is the user.
- Team areas: Fiona real estate, Ishika PE/VC, Emma UI/UX, Richards equities/bonds.

## Decisions (my calls, please check)

- **Stack:** plain HTML, CSS and JavaScript, no build step and no dependencies. Charts drawn with SVG/CSS. Reason: it opens by double-clicking `index.html` (stage fallback) and deploys to GitHub Pages or Vercel unchanged.
- **Data loaded via classic `<script>` tags, not `fetch` or ES modules**, because browsers block those on `file://`.
- **One shared fake client, J. Smith, $4,000,000 total.** Proposed split (to reconcile with teammates):

| Class | Value | Current | Proposed target | Drift |
|---|---|---|---|---|
| Real estate (net equity) | $1,300,000 | 32.5% | 25.0% | +7.5 |
| Equities | $1,250,000 | 31.25% | 35.0% | -3.75 |
| PE/VC | $900,000 | 22.5% | 17.5% | +5.0 |
| Bonds | $450,000 | 11.25% | 20.0% | -8.75 |
| Cash | $100,000 | 2.5% | 2.5% | 0 |

  Real estate (32.5% vs 25%) and the equity sector tilt (tech 38% vs 30%) come from the team's doc. Targets for the other classes, the PE/VC $900K and the bond total are my placeholders.
- **Calculator rule:** reserve cash for PE/VC capital calls due in the next 90 days first. Then split the remaining amount across underweight classes in proportion to their gap, never past a class's target. Illiquid classes (real estate, PE/VC) are flagged "needs a deal", not "buy now".
- **Seed events:** one PE/VC unfunded commitment with a call due within 90 days (so the liquidity alert fires), the NY office at 78% occupancy, and an old appraisal date. These match the team's alert examples.
- **Simulated extraction** uses canned results for 2 or 3 sample documents (capital call, rent roll, bond statement). Same screen later becomes real extraction.
- **Visual direction:** clean, light, professional finance look. Emma has final say on style.
- **File layout:** one script per tab (`equities.js`, `bonds.js`, `realestate.js`, `pevc.js`) plus `data.js`, `calc.js` and `overview.js`, so four people can work without merge conflicts.
- Footer disclaimer on every screen: "Fictional data. Illustrative only. Not investment advice."

## Left to the builder

Exact layout and styling, chart rendering details, naming, sample document contents, and how the
simulated upload animates.

## Pitch fit (so the build serves the talk)

Demo path, about 90 seconds: Overview shows the drift, then the capital-call alert, then the
upload-and-approve flow, then the next-dollar result. Each teammate owns their tab for the
walkthrough.
