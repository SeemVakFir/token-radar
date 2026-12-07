# Token Radar — pre-token protocols ranked by implied value

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/SeemVakFir/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/SeemVakFir/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Entry for make.fun's **"Build the best token launch radar"** (`token-radar-01`).

## What it does

`main.ts` reads the sealed DefiLlama snapshot (`/input/snapshot.json`, 758 protocols as of
2026-11-14), scores every protocol that records no token, and writes a ranked board of 240 rows
to `/output/board.json`, the dashboard's data to `/output/data.js`, and the judge's dossier to
`/output/dossier.json`. The dashboard (`dashboard/`) renders the board, a detail view for every
protocol, a live-token view, and the full-universe accounting — with no network.

## The model, stated (radar-2b)

Two scores per row, both derived from the snapshot's own figures — no protocol name is ever
special-cased:

- **Implied value.** A log-log comps curve (`log(mcap) = a + b × log(TVL)`) is fit at run time
  on the 128 tokened peers with a positive market cap, then adjusted by the category's own peer
  multiple (median peer mcap / fitted value, where the category has ≥ 5 peers), by 7-day TVL
  momentum (clamped −50% to +100%, weight 0.35), and by maturity (0.7 + 0.3 × min(age, 1095d) /
  1095d; unknown age reads as 365 days). Each row also shows its peer range (p25–p75 of the
  peers' residuals).
- **Launch Readiness (0–100).** Age without a token 30, momentum 25, scale in its category 25,
  chain spread 20. It filters the board's extra rows and is shown beside the value; it never
  moves a rank, which is purely implied value.

The board covers all 40 watchlist protocols, plus the 200 strongest other pre-token protocols
below the $50M floor. The other 758 protocols are accounted for in the dashboard: 49 pre-token
below the board cut, 416 that record a token (set aside, shown with the market's own value),
and 53 pre-token but excluded with a reason (exchanges, versioned pools).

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
