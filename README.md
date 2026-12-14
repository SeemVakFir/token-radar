# Token Radar: 2 Rank-Stable Picks Clear $85/h — WF Miss x2.58, Held-Out Odds AUC 0.854, 7/7 Verified

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/SeemVakFir/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/SeemVakFir/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Entry for make.fun's **"Build the best token launch radar"** (`token-radar-01`).

## What it does

`main.ts` reads the sealed DefiLlama snapshot (`/input/snapshot.json`, 758 protocols as of
2026-11-14) and writes a ranked board of **198 rows** — every rankable pre-token protocol, no
cut, all 40 watchlist protocols inside it — to `/output/board.json`, the dashboard's data to
`/output/data.js`, and the judge's dossier to `/output/dossier.json`. The other 560 protocols
are accounted for, never dropped: 416 already record a token (set aside at the market's own
value) and 144 pre-token protocols are set aside with the reason stated — exchanges, versioned
pools, and bridges/wrapped/staked forms of already-traded tokens, never ranked as pre-token.
198 + 416 + 144 = 758.

## The model, stated (radar-3.0)

The model was selected, not asserted. Fourteen candidate value forms — a log-log comps
curve, a quadratic curve, peer and category mcap/TVL ratios, log-space blends, and
slope-shrunk ensemble medians of blend, curve and a category-residual leg over a shrink
grid (0.7/0.8/0.9/1.0, residual shrinkage alpha=1, residuals against the shrunk curve) —
are scored blind at run time on the 128 peers that already record a token: leave-one-out
refits plus 25 seeded split-half tests, with walk-forward errors printed beside. The
winner, **ensemble shrink 0.8** (combined median log error 2.451 vs 2.496 for the blend
curve+ratio w=0.25 runner-up, 2.562 curve-only, 3.281 ratio-only; walk-forward miss
x2.58, LOO miss x3.30, 30.5% of blind peer prices within 2x), prices the board, adjusted
by 7-day growth and tokenless age. Tokenless age worsens both blind tests when removed;
growth is mixed under the ensemble (leave-one-out worsens without it, walk-forward
improves) and that mixed verdict is printed, not smoothed over. Chain spread and a
control term (another protocol's growth) fail the two-blind gate and are rejected in
print. Ablation, per-category errors, range coverage and the board's implied/TVL
distribution against the peers' actual mcap/TVL distribution are all rendered on the
dashboard's Validation tab.

- **Launch odds**: ridge logistic regression over **all 758 protocols** (age, TVL, chains,
  growth, category, sibling-family and name-family token rates — token status of same-family
  protocols such as aave-*, counted from the training fold only, leave-one-out within it —
  chain target-encoding shape (max/mean/min/spread/first chain), TVL/age hinges, age
  buckets, capped age and missingness interactions; never the mcap/gecko/symbol fields that define
  the outcome; a missing listing date is a stated feature, not a dropped row), scored seeded
  5-fold out-of-fold: **Brier 0.1557, AUC 0.8543** against base-rate 0.2476 and the old
  age-bucket candidate at 0.225. Every claim is held out — each protocol scored by a fold
  model that never saw it. For scale alignment only, the same final fit scored on its own
  training protocols reads Brier 0.1337 / AUC 0.8945; that same-data number is not held out
  and is never used for ranking or claims. Odds price the odds column as context and are
  never multiplied into the value.
  Expected value is its own column, conditional on launch.
- **Challenger, printed**: the accuracy winner compresses the board — only **2 rows
  clear the $85/h gate** (net $88.9/h and $87.8/h, ranks #1–#2, bootstrap rank p10–p90
  #1–#1 and #2–#2), against 4 under the less accurate blend challenger (combined 2.496).
  Accuracy won the selection; the shorter short list (picks 4→2) is the printed cost,
  and the challenger stays in print on the cover and Validation tab. Break-even wallets
  and bootstrap-p10 rates print on the cover; implied value soft-caps at $51.7M (peer p80).
- **Rank stability**: 200 seeded bootstrap refits of the peer set reprice the whole board;
  every row carries rank and implied-value p10–p90 ranges. Conformal-style 80% intervals
  per category print measured walk-forward coverage beside the nominal level.
- A generated **research note** (`research.md` in the dossier, Research tab on the page)
  states the board, the blind selection, the plausibility distribution and the limits —
  every figure interpolated from the snapshot at run time.
- **Farm verdicts** (2 WORTH IT / 29 MARGINAL / 167 SKIP) use one stated scenario: airdrop
  pool = 10% of implied value over 20,000 qualifying wallets, against sunk gas, fees and time.
- **Launch Readiness (0–100)** — age 30, momentum 25, scale 25, chain spread 20 — is shown
  beside the value and never moves a rank.
- An **integrity strip** recomputes sampled rows in the browser from the fitted constants
  and prints seven PASS/FAIL chips: recompute error, coverage totals, watchlist, farm-step
  shape, odds bounds, conformal containment, bootstrap ordering.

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
