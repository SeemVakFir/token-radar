# Token Radar v3 — 758 accounted, 198 ranked, 40/40 watchlist, model picked blind (LOO x3.41 vs x5.29 ratio-only), odds Brier 0.214 / AUC 0.712, 200-bootstrap rank ranges, 7/7 integrity, costed farm verdicts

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

The model was selected, not asserted. Ten candidate value forms — a log-log comps curve, a
quadratic curve, peer and category mcap/TVL ratios, and log-space blends — are scored blind at
run time on the 128 peers that already record a token: leave-one-out refits plus 25 seeded
split-half tests, with walk-forward errors printed beside. The winner, **blend curve+ratio
w=0.25** (combined median log error 2.496 vs 2.563 curve-only and 3.281 ratio-only), prices
the board, adjusted by 7-day growth and tokenless age — both terms kept only because two-blind
tests (leave-one-out and walk-forward) worsen without them. Chain spread and a control term
(another protocol's growth) fail the same gate and are rejected in print. Ablation,
per-category errors, range coverage and the board's implied/TVL distribution against the
peers' actual mcap/TVL distribution are all rendered on the dashboard's Validation tab.

- **Launch odds**: age-bucket vs category-and-age shrunk cohort rates, scored blind
  (Brier + log-loss leave-one-out, 5-fold CV, time-split); the winner prices the odds column
  as context and is never multiplied into the value. Expected value is its own column.
- **Rank stability**: 200 seeded bootstrap refits of the peer set reprice the whole board;
  every row carries rank and implied-value p10–p90 ranges. Conformal-style 80% intervals
  per category print measured walk-forward coverage beside the nominal level.
- A generated **research note** (`research.md` in the dossier, Research tab on the page)
  states the board, the blind selection, the plausibility distribution and the limits —
  every figure interpolated from the snapshot at run time.
- **Farm verdicts** (27 WORTH IT / 65 MARGINAL / 106 SKIP) use one stated scenario: airdrop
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
