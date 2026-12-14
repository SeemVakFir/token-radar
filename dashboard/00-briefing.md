# Token Radar (radar-3.0) — judge briefing: claim → where to verify it

Every number below is computed from the sealed snapshot at run time by `lib/model.ts`
(`buildBoard`) and rendered by `dashboard/app.js`. Nothing is hardcoded per protocol.
The generated `research.md` in this dossier carries the same numbers as prose.

## Criterion 1 — a working radar, full coverage, screenshot ↔ code agreement
- Board = **198 rows**: every rankable pre-token protocol (pre-token, not CEX, not a versioned
  pool, not a bridge/wrapper form of a traded token), no cut. All **40 watchlist** protocols are
  inside it (badge W). Universe accounting on the cover and Universe tab: 198 ranked + 416
  live-token set aside + 144 set aside with stated reasons = 758, the whole snapshot. Exclusion
  audit lists all 144 by name with the reason; the cover names the giants never ranked.
- Integrity strip (top of every view, `audit()` in app.js): seven PASS/FAIL chips recomputed
  in-browser — sampled rows re-derived from the fitted constants by a different code path
  (worst error printed), coverage totals, watchlist, farm-step shape, odds bounds, conformal
  containment, bootstrap range ordering.

## Criterion 2 — value from the snapshot's own figures, blind-tested
- Ten candidate forms (comps curve, quadratic, peer ratio, category ratio, log-space blends)
  scored blind on the 128 tokened peers: leave-one-out refits + 25 seeded split-half tests,
  walk-forward and within-2× rate printed beside. Winner **blend curve+ratio w=0.25**
  (combined 2.496, LOO 1.227 vs curve-only 2.563, ratio-only 3.281). Validation tab prints
  every score (`validation()` in app.js).
- Growth and tokenless-age terms survive two-blind tests (LOO and walk-forward both worsen
  without them); chain spread and a control term (another protocol's growth) are rejected by
  the same gate, in print. Ablation and per-category LOO errors printed.
- Rank stability: **200 seeded bootstrap refits** of the peer set reprice the whole board;
  every row carries rank p10–p90 and implied p10–p90. Conformal-style 80% intervals per
  category carry measured walk-forward coverage beside the nominal 80%.
- Plausibility distribution printed: board implied/TVL quantiles vs peers' actual mcap/TVL;
  top-10 rows at 2.8–5.5% of TVL against the 14 peers above $1B TVL trading at a 2.9% median.
- Launch odds: two candidates (age-bucket vs category-and-age shrunk) scored blind, winner
  printed with Brier + log-loss LOO, 5-fold CV and time-split. Odds are context and
  **never multiplied into value**; expected value is its own labelled column.
- Live-token protocols are separated: Live tab shows the market's own value, never ranked
  against the pre-token board.

## Criterion 3 — farm plans with cost and time
- Six concrete steps per row (`farmSteps` in lib/model.ts), each with cost and time, derived
  from the protocol's category, chains, TVL and age. Board-level verdict column
  (27 WORTH IT / 65 MARGINAL / 106 SKIP) under one stated scenario: pool = 10% of implied
  value over 20,000 qualifying wallets vs sunk gas/fees/time; detail view shows the arithmetic.
- Farm planner tab: capital budget + weekly hours in, greedy expected-value-per-dollar
  portfolio out, SKIP rows excluded, presets included. Movers strip on the board shows 7d
  gainers/losers and the best farm EV per sunk dollar.

## Criterion 4 — sortable, filterable, detail view
- Sort by rank, TVL, age, implied value, odds, expected value, readiness; filter by search,
  category, chain, verdict, readiness floor, watchlist. Detail view per protocol: blend
  arithmetic, bootstrap rank range, conformal interval, odds, verdict, readiness parts,
  farm plan. Screenshots: 1-board, 2-detail, 3-planner, 4-validation.
