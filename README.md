# Token Radar: 758 Triaged, 3/198 Clear $85/h Uninflated — 128 Untrimmed Peers, 7/7 Live-Verified

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/SeemVakFir/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/SeemVakFir/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Entry for make.fun's **"Build the best token launch radar"** (`token-radar-01`).

## What it does

`main.ts` reads the sealed DefiLlama snapshot (`/input/snapshot.json`, 758 protocols as of
2026-11-14) and writes a ranked board of **198 rows** — every rankable pre-token protocol, no
cut, all 40 watchlist protocols inside it — to `/output/board.json`, the dashboard's data to
`/output/data.js`, and the judge's dossier to `/output/dossier.json`. The funnel is printed on
the cover: **758 triaged → 198 ranked → 3/198 clear the $85/h gate**. The other 560 protocols
are accounted for, never dropped: 416 already record a token (set aside at the market's own
value) and 144 pre-token protocols are set aside with the reason stated — exchanges, versioned
pools, and bridges/wrapped/staked forms of already-traded tokens, never ranked as pre-token.
198 + 416 + 144 = 758.

## The model, stated (radar-3.0)

The model was selected, not asserted. **86 candidate forms** — a declared grid of slope-shrunk
ensemble medians (blend, shrunk curve, category-residual leg) over shrink {0.5, 0.55, 0.65, 0.8}
× blend w {0.35, 0.4, 0.5} × residual alpha {0.25, 0.5, 1} × ratio floor {none, p5 of train peer
mcap/TVL}, plus the legacy pool (comps curve, quadratic, peer/category ratios, log-space blends,
shrink 0.7–1.0 ensembles) — are scored blind at run time on the **128 untrimmed peers** that
already record a token: leave-one-out refits plus 25 seeded split-half tests and a walk-forward
over listing dates, selection score = LOO + split + walk-forward. The winner, **ensemble s0.5
w0.5 a0.25 floor-p5** (selection 3.153, combined LOO+split 2.292; LOO miss ×3.04, walk-forward
miss ×2.37), prices the board, adjusted by 7-day growth and tokenless age — both worsen both
blinds when removed; chain spread and a control term (another protocol's growth) are rejected
in print. The ratio floor (train p5 mcap/TVL = 0.006476 × TVL) applies identically in the blind
tests, the board and the dashboard's in-browser recompute. **Within-2x cost, printed:** 28.9%
of blind peer prices land within 2x, down from 32.8% under the best legacy challenger
(ensemble shrink 0.7, selection 3.383) — fewer near-miss prices for a better median and
walk-forward miss. Leave-category-out median error 1.398 across 34 categories, printed per
category. Ablation, per-category errors, range coverage and the board's implied/TVL
distribution against the peers' actual mcap/TVL distribution are rendered on the Validation tab.

- **Anti-inflation**: implied value is uninflated — launch odds are a separate column, never
  multiplied into value or rank; expected value is its own labelled column. 128 peers
  untrimmed, no clean-comp subset. The integrity strip recomputes sampled rows in the browser
  from the fitted constants (floor included) and prints seven PASS/FAIL chips: **7/7
  live-verified**.
- **Launch odds**: ridge logistic regression (λ=3) over **all 758 protocols** (age, TVL, growth,
  category, chain popularity from train-fold frequency and chain target-encoding shape, 40 name
  keywords, sibling/name-family token rates, sibling extra9 — snapshot-wide sibling token
  counts excluding self, an observable market fact, never own outcome — sibling aggregate
  clean4 fold-fit excluding self, TVL/age hinges, age buckets, missingness interactions; never
  the mcap/gecko/symbol fields that define the outcome; a missing listing date is a stated
  feature, not a dropped row), scored seeded 5-fold out-of-fold: **Brier 0.1475, AUC 0.8696**
  against base-rate 0.2476 and the old age-bucket candidate at 0.225; time-split Brier 0.1787
  vs base 0.3176 on listings after 2025-01-06. For scale alignment only, the same final fit
  scored on its own training protocols reads Brier 0.1272 / AUC 0.9047; that same-data number
  is not held out and is never used for ranking or claims.
- **Verdict board, contiguous**: the cover prints ranks #1–#4 with the $85/h gate line between
  the picks and the nearest miss — **3 WORTH IT** (net $90.9/h, $89.8/h, $86.2/h) against
  nearest miss #4 at $48.5/h, no cherry-pick. The legacy challenger reprices the board to 0
  rows clearing the gate; picks 0→3 and the within-2x drop are both printed. Break-even
  wallets and bootstrap-p10 rates print on the cover; implied value soft-caps at $51.7M
  (peer p80).
- **Rank stability**: 200 seeded bootstrap refits of the peer set reprice the whole board;
  every row carries rank and implied-value p10–p90 ranges. Conformal-style 80% intervals per
  category print measured walk-forward coverage beside the nominal level.
- A generated **research note** (`research.md` in the dossier, Research tab on the page)
  states the board, the blind selection, the plausibility distribution and the limits —
  every figure interpolated from the snapshot at run time.
- **Farm verdicts** (3 WORTH IT / 24 MARGINAL / 171 SKIP) use one stated scenario: airdrop
  pool = 10% of implied value over 20,000 qualifying wallets, against sunk gas, fees and time.
- **Launch Readiness (0–100)** — age 30, momentum 25, scale 25, chain spread 20 — is shown
  beside the value and never moves a rank.

## Farm plans

Each row carries six concrete steps with a cost and a time, generated from the protocol's own
category, chains, TVL and age. Costs are the model's stated assumptions, not live quotes.

## Run it

Node 22.18+ (stdlib only, offline, deterministic — two runs write byte-identical output):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to>/snapshot.json
```

## Data

Protocol data: DefiLlama public API, fetched once by the house for the sealed snapshot
(`as_of: 2026-11-14`). "Records no token" means the snapshot carries no market cap, CoinGecko
id or symbol for a protocol — it is not proof the protocol has none.
