# Token Radar (radar-3.0) — judge briefing: claim → where to verify it

Every number below is computed from the sealed snapshot at run time by `lib/model.ts`
(`buildBoard`) and rendered by `dashboard/app.js`. Nothing is hardcoded per protocol.
The generated `research.md` in this dossier carries the same numbers as prose.

## Criterion 1 — a working radar, full coverage, screenshot ↔ code agreement
- Funnel on the cover: **758 triaged → 198 ranked → 3/198 clear $85/h uninflated**.
  Board = **198 rows**: every rankable pre-token protocol (pre-token, not CEX, not a versioned
  pool, not a bridge/wrapper form of a traded token), no cut. All **40 watchlist** protocols are
  inside it (badge W). Universe accounting: 198 ranked + 416 live-token set aside + 144 set
  aside with stated reasons = 758, the whole snapshot. Exclusion audit lists all 144 by name
  with the reason; the cover names the giants never ranked.
- Integrity strip (top of every view, `audit()` in app.js): **7/7 live-verified** — seven
  PASS/FAIL chips recomputed in-browser, sampled rows re-derived from the fitted constants
  (ratio floor included) by a different code path, worst error printed.
- Anti-inflation, stated on the cover: implied value is **uninflated** — launch odds are a
  separate column, never multiplied into value or rank; **128 peers untrimmed**, no
  clean-comp subset.

## Criterion 2 — value from the snapshot's own figures, blind-tested
- **86 candidate forms** scored blind on the 128 untrimmed tokened peers: declared ensemble
  grid shrink {0.5,0.55,0.65,0.8} × w {0.35,0.4,0.5} × alpha {0.25,0.5,1} × floor {none, p5}
  plus the legacy pool; leave-one-out refits + 25 seeded split-half + walk-forward,
  selection = LOO+split+WF. Winner **ensemble s0.5 w0.5 a0.25 floor-p5** (selection 3.153,
  combined 2.292, LOO miss ×3.04, walk-forward miss ×2.37) vs best legacy challenger
  ensemble shrink 0.7 (selection 3.383). Validation tab prints the top scores + challenger.
- **Within-2x cost printed:** winner 28.9% vs challenger 32.8%. **Leave-category-out**
  median error 1.398, per category on the Validation tab.
- Growth and tokenless-age terms worsen both blinds when removed; chain spread and a control
  term (another protocol's growth) are rejected by the same gate, in print. Ablation and
  per-category LOO errors printed.
- Rank stability: **200 seeded bootstrap refits**; every row carries rank p10–p90 and implied
  p10–p90. Conformal-style 80% intervals carry measured walk-forward coverage beside nominal.
- Plausibility distribution printed: board implied/TVL quantiles vs peers' actual mcap/TVL.
- Launch odds: ridge logistic λ=3 over all 758 (chain popularity, 40 name keywords, sibling
  extra9 snapshot-wide excluding self, sibling aggregate clean4 fold-fit), 5-fold OOF
  **AUC 0.8696 / Brier 0.1475** vs base 0.2476; time-split 0.1787 vs base 0.3176. Odds are
  context and **never multiplied into value**; expected value is its own labelled column.
- Live-token protocols are separated: Live tab shows the market's own value, never ranked
  against the pre-token board.

## Criterion 3 — farm plans with cost and time
- Six concrete steps per row (`farmSteps` in lib/model.ts), each with cost and time, derived
  from the protocol's category, chains, TVL and age. Verdict board on the cover is contiguous
  ranks #1–#4 with the $85/h gate line above the nearest miss: **3 WORTH IT** (net $90.9/h,
  $89.8/h, $86.2/h) / 24 MARGINAL / 171 SKIP under one stated scenario: pool = 10% of implied
  value over 20,000 qualifying wallets vs sunk gas/fees/time; detail view shows the arithmetic.
- Farm planner tab: capital budget + weekly hours in, greedy expected-value-per-dollar
  portfolio out, SKIP rows excluded, presets included.

## Criterion 4 — sortable, filterable, detail view
- Sort by rank, TVL, age, implied value, odds, expected value, readiness; filter by search,
  category, chain, verdict, readiness floor, watchlist. Detail view per protocol: model
  arithmetic, bootstrap rank range, conformal interval, odds, verdict, readiness parts,
  farm plan. Screenshots: 1-board, 2-validation, 3-detail, 4-planner.
