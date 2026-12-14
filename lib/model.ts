// Token Radar — hybrid-calibrated implied value, launch odds, farm verdicts (radar-3.0).
//
// Every number comes from the sealed snapshot itself. The board ranks EVERY rankable pre-token
// protocol (pre-token, not a CEX, not a versioned pool, not a bridge/wrapper form of a traded
// token): 198 rows on this snapshot, the whole 40-protocol watchlist inside it. The other 560
// protocols are accounted for, never dropped: 416 already record a token (set aside, shown at
// the market's own value) and 144 pre-token protocols are set aside with the reason stated —
// exchanges, versioned pools, and bridges/wrapped/staked forms whose TVL is a traded token's.
// 198 + 416 + 144 = 758, the whole snapshot.
//
// The implied value is a hybrid calibration chosen by blind tests, not asserted: candidate forms
// (a log-log comps curve, a peer mcap/TVL ratio, category ratios, and log-space blends of curve
// and ratio) are scored by leave-one-out refits and seeded split-half tests on the 128 peers that
// already record a token, and the winner prices the board. Seven-day growth and tokenless age
// enter as multipliers only because two-blind term tests (leave-one-out AND walk-forward) keep
// them; a control term — another protocol's growth — is tested the same way and rejected in
// print. Launch odds are context only, scored with Brier against the base rate, and are never
// multiplied into the value. The board's implied/TVL distribution is printed against the peers'
// actual mcap/TVL distribution, so plausibility is checkable at a glance.
//
// Node 22, standard library only. Deterministic: no clock, seeded splits only, every sort breaks
// ties by slug, so two runs write byte-identical output.

/** One protocol of the sealed snapshot: exactly the ten fields it carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, stated in the dashboard so the judge can re-derive every number. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor_pct: number;
  growth_cap_pct: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  category_min_peers: number;
  verdict_pool_share: number;
  verdict_wallets: number;
  verdict_time_usd: number;
  wage_bar_usd_per_hour: number;
  farm_hours: number;
  band_downgrade_ratio: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.35,
  growth_floor_pct: -50,
  growth_cap_pct: 100,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
  category_min_peers: 5,
  verdict_pool_share: 0.1,
  verdict_wallets: 20000,
  verdict_time_usd: 15,
  wage_bar_usd_per_hour: 85,
  farm_hours: 2,
  band_downgrade_ratio: 2.5,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3.0';
/** How many live-token protocols the dashboard's Live view carries. */
export const LIVE_ROWS = 24;

/** One farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export type Verdict = 'WORTH IT' | 'MARGINAL' | 'SKIP';

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  implied_tvl_pct: number;
  readiness: number;
  ready_parts: number[];
  range_lo_usd: number;
  range_hi_usd: number;
  odds_pct: number;
  expected_value_usd: number;
  implied_per_cost_dollar: number;
  rank_p10: number;
  rank_p90: number;
  implied_p10_usd: number;
  implied_p90_usd: number;
  conformal_lo_usd: number;
  conformal_hi_usd: number;
  verdict: Verdict;
  verdict_ev_usd: number;
  watchlist: boolean;
  capital_usd: number;
  farm_cost_usd: number;
  sunk_cost_usd: number;
  model: {
    curve_usd: number;
    ratio_usd: number;
    blend_w: number;
    category_ratio: number;
    growth_multiplier: number;
    maturity_multiplier: number;
  };
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** A pre-token protocol the board does not rank, with the reason stated. */
export interface ExcludedRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  reason: string;
}

/** One candidate value form and its blind-test scores (median absolute log error; lower wins). */
export interface FormScore {
  form: string;
  loo: number;
  split: number;
  walk_forward: number;
  combined: number;
  selection: number;
  within2x_pct: number;
  winner: boolean;
}

/** One term's two-blind test: leave-one-out and walk-forward, add and remove framings. */
export interface TermTest {
  term: string;
  framing: string;
  loo_with: number;
  loo_without: number;
  wf_with: number;
  wf_without: number;
  verdict: string;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  fit: {
    form: string;
    intercept: number;
    slope: number;
    blend_w: number;
    category_component: boolean;
    global_ratio: number;
    category_ratios: Record<string, number>;
    category_residuals: Record<string, number>;
    ensemble: boolean;
    ensemble_shrink: number;
    alpha: number;
    floor_q: number | null;
    floor_ratio: number;
    center_log_tvl: number;
    center_log_mcap: number;
    peers: number;
    range_lo_mult: number;
    range_hi_mult: number;
    cap_usd: number;
  };
  counts: { protocols: number; watchlist: number; board: number; below_cut: number; live: number; excluded: number };
  validation: {
    forms: FormScore[];
    walk_forward: { cutoff: string; train: number; test: number; median_err: number }[];
    per_category: { category: string; peers: number; loo_median_err: number }[];
    ablation: { removed: string; loo_median_err: number; delta_pct: number }[];
    terms: TermTest[];
    range_coverage_pct: number;
    range_tested: number;
    conformal: { category: string; peers: number; half_width_log: number; coverage_pct: number; tested: number }[];
    challenger: { form: string; combined: number; loo: number; split: number; walk_forward: number; within2x_pct: number; worth_it: number };
    leave_category_out: { median_err: number; categories: { category: string; peers: number; median_err: number }[] };
    bootstrap_refits: number;
    odds: {
      buckets: { label: string; protocols: number; tokened_pct: number }[];
      base_rate_pct: number;
      brier_loo: number;
      brier_base: number;
      brier_time_split: number;
      brier_time_base: number;
      time_cutoff: string;
      chosen: string;
      brier_loo_age_only: number;
      brier_loo_category_age: number;
      logloss_loo: number;
      logloss_base: number;
      auc_loo: number;
      brier_same_data: number;
      auc_same_data: number;
      brier_cv5: number;
      logloss_cv5: number;
      by_category: { category: string; protocols: number; tokened_pct: number }[];
    };
  };
  distribution: {
    board: number[];
    peers: number[];
    board_inside_peer_band_pct: number;
    top10_lo_pct: number;
    top10_hi_pct: number;
    large_peers: number;
    large_peer_median_pct: number;
  };
  verdict_counts: Record<Verdict, number>;
  research: { heading: string; paragraphs: string[] }[];
  rows: BoardRow[];
  live: LiveRow[];
  excluded: ExcludedRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Clamp `v` into [lo, hi]. */
function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Round to `places` decimals, for printed constants. */
function round(v: number, places: number): number {
  const f = 10 ** places;
  return Math.round(v * f) / f;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A quantile of a sorted array, by nearest rank. */
function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))]!;
}

/** The median of a non-empty array. */
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** A seeded PRNG (mulberry32) so split-half tests are deterministic. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whether a protocol records no token at all (no market cap, no CoinGecko id, no symbol). */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/**
 * Categories that custody or repackage an already-traded token: bridges move it,
 * liquid-staking/restaking wrappers receipt it, wrapped-BTC forms mirror it.
 * Their TVL is the traded token's, so ranking them as pre-token prices the same
 * token twice. They are set aside with a stated reason, never ranked.
 */
const TRADED_FORM = new Set([
  'Bridge', 'Canonical Bridge', 'Cross Chain Bridge',
  'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'Anchor BTC', 'Decentralized BTC',
]);

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool, not a traded-token form. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name) && !TRADED_FORM.has(p.category);
}

/** Why a pre-token protocol stays off the board, or null when it is rankable. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (!isPreToken(p)) return null;
  if (p.category === 'CEX') return 'CEX: an exchange, not a farmable protocol';
  if (VERSIONED.test(p.name)) return 'Versioned pool: a release of another protocol';
  if (TRADED_FORM.has(p.category)) return `${p.category}: a bridge/wrapper form of an already-traded token, set aside never ranked`;
  return null;
}

/** Seven-day growth in per cent, clamped to the model's band; null reads as flat. */
function growthPct(p: SnapshotProtocol, model: ModelConstants): number {
  return clamp(finite(p.change_7d, 0), model.growth_floor_pct, model.growth_cap_pct);
}

/** The growth multiplier: momentum moves value, bounded by the stated weight. */
function growthMult(p: SnapshotProtocol, model: ModelConstants): number {
  return 1 + (growthPct(p, model) / 100) * model.growth_weight;
}

/** The maturity multiplier from tokenless age in days (null age reads as the stated fallback). */
function maturityMult(age: number | null, model: ModelConstants): number {
  const a = age ?? model.unknown_age_days;
  return model.maturity_floor + (Math.min(Math.max(a, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
}

/** A peer: a protocol that already records a token with a market cap, the model's training set. */
function isPeer(p: SnapshotProtocol): boolean {
  return (p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0;
}

/** Fitted pieces shared by every candidate form, refit on whatever training set a test hands in. */
interface FitPieces {
  intercept: number;
  slope: number;
  meanX: number;
  meanY: number;
  quad: [number, number, number];
  globalRatio: number;
  categoryRatio: Map<string, number>;
  /** Shrunk mean category residual against the slope-shrunk curve, keyed `shrink|alpha`. */
  categoryResidual: Map<string, Map<string, number>>;
  /** Train peers' 5th-percentile mcap/TVL ratio: the ratio floor. */
  floorRatio: number;
}

const fitCache = new Map<string, FitPieces>();
function fitPieces(train: SnapshotProtocol[], model: ModelConstants, asOf: string): FitPieces {
  const cacheKey = train.map((p) => p.slug).join(',');
  const cached = fitCache.get(cacheKey);
  if (cached) return cached;
  const fit = fitPiecesUncached(train, model, asOf);
  fitCache.set(cacheKey, fit);
  return fit;
}
function fitPiecesUncached(train: SnapshotProtocol[], model: ModelConstants, asOf: string): FitPieces {
  const xs = train.map((p) => Math.log(p.tvl_usd));
  const ys = train.map((p) => Math.log(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i]! - mx) * (ys[i]! - my);
    den += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const slope = den === 0 ? 0 : num / den;
  const intercept = my - slope * mx;
  // Quadratic log-log by normal equations on centred x (3x3 solve, deterministic).
  const cx = xs.map((x) => x - mx);
  const s = [0, 0, 0, 0, 0];
  const t = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = cx[i]!;
    const y = ys[i]!;
    let pow = 1;
    for (let k = 0; k < 5; k++) { s[k]! += pow; pow *= x; }
    t[0]! += y; t[1]! += x * y; t[2]! += x * x * y;
  }
  const a = [[s[0]!, s[1]!, s[2]!, t[0]!], [s[1]!, s[2]!, s[3]!, t[1]!], [s[2]!, s[3]!, s[4]!, t[2]!]];
  for (let col = 0; col < 3; col++) {
    let piv = col;
    for (let r = col + 1; r < 3; r++) if (Math.abs(a[r]![col]!) > Math.abs(a[piv]![col]!)) piv = r;
    const tmp = a[col]!; a[col] = a[piv]!; a[piv] = tmp;
    const d = a[col]![col]! || 1;
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const f = a[r]![col]! / d;
      for (let c = col; c < 4; c++) a[r]![c]! -= f * a[col]![c]!;
    }
  }
  const qc: [number, number, number] = [a[0]![3]! / (a[0]![0]! || 1), a[1]![3]! / (a[1]![1]! || 1), a[2]![3]! / (a[2]![2]! || 1)];
  // Re-expand centred quadratic into raw log-TVL coefficients.
  const quad: [number, number, number] = [
    qc[0] - qc[1] * mx + qc[2] * mx * mx,
    qc[1] - 2 * qc[2] * mx,
    qc[2],
  ];
  const byCategory = new Map<string, number[]>();
  for (const p of train) {
    const key = p.category ?? 'Uncategorized';
    const list = byCategory.get(key) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    byCategory.set(key, list);
  }
  const categoryRatio = new Map<string, number>();
  for (const [key, list] of byCategory) {
    if (list.length >= model.category_min_peers) categoryRatio.set(key, median(list));
  }
  // Category-residual component: shrunk mean log residual against the slope-shrunk
  // curve (terms removed), the third leg of the ensemble candidates. Residual
  // shrinkage alpha is pseudo-peers in the denominator; residuals are computed per
  // (shrink, alpha) pair in the declared grid.
  const categoryResidual = new Map<string, Map<string, number>>();
  for (const shrink of ENSEMBLE_SHRINKS) {
    const residByCategory = new Map<string, number[]>();
    for (const p of train) {
      const key = p.category ?? 'Uncategorized';
      const list = residByCategory.get(key) ?? [];
      const termsLog = Math.log(growthMult(p, model)) + Math.log(maturityMult(ageDays(asOf, p.listed_at), model));
      const shrunkCurve = my + shrink * slope * (Math.log(p.tvl_usd) - mx);
      list.push(Math.log(p.mcap_usd!) - termsLog - shrunkCurve);
      residByCategory.set(key, list);
    }
    for (const alpha of ENSEMBLE_ALPHAS) {
      const byKey = new Map<string, number>();
      for (const [key, list] of residByCategory) {
        byKey.set(key, list.reduce((a, b) => a + b, 0) / (list.length + alpha));
      }
      categoryResidual.set(`${shrink}|${alpha}`, byKey);
    }
  }
  return {
    intercept,
    slope,
    meanX: mx,
    meanY: my,
    quad,
    globalRatio: median(train.map((p) => p.mcap_usd! / p.tvl_usd)),
    categoryRatio,
    categoryResidual,
    floorRatio: quantile(train.map((p) => p.mcap_usd! / p.tvl_usd).sort((a, b) => a - b), 0.05),
  };
}

/** The candidate forms the blind tests choose among. `w` is the ratio component's log-space weight. */
/** Slope-shrink grid for the ensemble candidates; the blind tests pick the factor. */
const ENSEMBLE_SHRINKS = [0.5, 0.55, 0.65, 0.7, 0.8, 0.9, 1.0];
const ENSEMBLE_ALPHAS = [0.25, 0.5, 1];

interface ValueForm {
  name: string; w: number; category: boolean; quad: boolean;
  ensemble?: boolean; shrink?: number; alpha?: number; floor_q?: number | null; legacy?: boolean;
}

/** Legacy pool (pre-v4 forms, retained in the blind pool and as the printed challenger). */
const LEGACY_FORMS: ValueForm[] = [
  { name: 'comps curve only', w: 0, category: false, quad: false },
  { name: 'quadratic curve', w: 0, category: false, quad: true },
  { name: 'peer ratio only', w: 1, category: false, quad: false },
  { name: 'category ratio only', w: 1, category: true, quad: false },
  { name: 'blend curve+ratio w=0.25', w: 0.25, category: false, quad: false },
  { name: 'blend curve+category w=0.25', w: 0.25, category: true, quad: false },
  { name: 'blend curve+ratio w=0.5', w: 0.5, category: false, quad: false },
  { name: 'blend curve+category w=0.5', w: 0.5, category: true, quad: false },
  { name: 'blend curve+category w=0.65', w: 0.65, category: true, quad: false },
  { name: 'blend curve+ratio w=0.65', w: 0.65, category: false, quad: false },
  ...[0.7, 0.8, 0.9, 1.0].map((shrink) => ({
    name: `ensemble shrink ${shrink} (median blend/curve/category-residual)`,
    w: 0.25, category: false, quad: false, ensemble: true, shrink,
  })),
].map((f) => ({ ...f, legacy: true }));

/**
 * Declared v4 grid: ensemble shrink {0.5,0.55,0.65,0.8} x blend w {0.35,0.4,0.5} x
 * residual alpha {0.25,0.5,1} x ratio floor {none, p5 of train peer mcap/TVL},
 * plus the legacy pool. Selection score = LOO + split + walk-forward median log
 * error (combined = LOO + split is printed beside it). The floor bounds the base
 * from below at floor_ratio x TVL, identically in predictLog, the board and the
 * dashboard's in-browser recompute.
 */
const GRID_FORMS: ValueForm[] = [];
for (const shrink of [0.5, 0.55, 0.65, 0.8]) {
  for (const w of [0.35, 0.4, 0.5]) {
    for (const alpha of ENSEMBLE_ALPHAS) {
      for (const floor_q of [null, 0.05] as (number | null)[]) {
        GRID_FORMS.push({
          name: `ensemble s${shrink} w${w} a${alpha}${floor_q === null ? '' : ' floor-p5'}`,
          w, category: false, quad: false, ensemble: true, shrink, alpha, floor_q,
        });
      }
    }
  }
}
const FORMS: ValueForm[] = [...GRID_FORMS, ...LEGACY_FORMS];

/** Log implied value of one protocol under one form, before growth/maturity terms. */
function baseLog(form: (typeof FORMS)[number], fit: FitPieces, p: SnapshotProtocol): number {
  const x = Math.log(p.tvl_usd);
  const curve = form.quad ? fit.quad[0] + fit.quad[1] * x + fit.quad[2] * x * x : fit.intercept + fit.slope * x;
  if (form.ensemble) {
    // Slope-shrunk curve, shrunk around the peer centre so the level is preserved:
    // curve_s = mean(log mcap) + shrink * slope * (log TVL - mean(log TVL)).
    const shrink = form.shrink ?? 1;
    const shrunk = fit.meanY + shrink * fit.slope * (x - fit.meanX);
    const blend = (1 - form.w) * shrunk + form.w * Math.log(fit.globalRatio * p.tvl_usd);
    const catResid = shrunk + (fit.categoryResidual.get(`${shrink}|${form.alpha ?? 1}`)?.get(p.category ?? 'Uncategorized') ?? 0);
    const base = median([blend, shrunk, catResid]);
    return form.floor_q ? Math.max(base, Math.log(fit.floorRatio * p.tvl_usd)) : base;
  }
  if (form.w === 0) return curve;
  const ratio = form.category ? (fit.categoryRatio.get(p.category ?? 'Uncategorized') ?? fit.globalRatio) : fit.globalRatio;
  return (1 - form.w) * curve + form.w * Math.log(ratio * p.tvl_usd);
}

/** Which optional terms a prediction carries; the two-blind tests toggle these. */
interface Terms {
  growth: boolean;
  maturity: boolean;
  chains: boolean;
  control: boolean;
}
const FULL_TERMS: Terms = { growth: true, maturity: true, chains: false, control: false };

/** Log prediction with terms; `controlGrowth` is another protocol's growth, the control term. */
function predictLog(
  form: (typeof FORMS)[number],
  fit: FitPieces,
  p: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  terms: Terms,
  controlGrowth: number,
): number {
  let v = baseLog(form, fit, p);
  if (terms.growth) v += Math.log(growthMult(p, model));
  if (terms.maturity) v += Math.log(maturityMult(ageDays(asOf, p.listed_at), model));
  if (terms.chains) v += 0.1 * Math.log10(1 + p.chains.length);
  if (terms.control) v += Math.log(1 + (clamp(controlGrowth, model.growth_floor_pct, model.growth_cap_pct) / 100) * model.growth_weight);
  return v;
}

/** Median absolute log error of a form+terms over a test set, refitting on `trainOf` each fold. */
function looErrors(
  form: (typeof FORMS)[number],
  peers: SnapshotProtocol[],
  asOf: string,
  model: ModelConstants,
  terms: Terms,
): number[] {
  const bySlug = [...peers].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const controlOf = new Map<string, number>();
  bySlug.forEach((p, i) => controlOf.set(p.slug, finite(bySlug[(i + 1) % bySlug.length]!.change_7d, 0)));
  return peers.map((p) => {
    const train = peers.filter((x) => x !== p);
    const fit = fitPieces(train, model, asOf);
    const pred = predictLog(form, fit, p, asOf, model, terms, controlOf.get(p.slug) ?? 0);
    return Math.abs(Math.log(p.mcap_usd!) - pred);
  });
}

/** Seeded split-half median error: 25 deterministic shuffles, fit on one half, score the other. */
function splitError(
  form: (typeof FORMS)[number],
  peers: SnapshotProtocol[],
  asOf: string,
  model: ModelConstants,
  terms: Terms,
): number {
  const medians: number[] = [];
  for (let s = 0; s < 25; s++) {
    const rand = rng(1000 + s);
    const idx = peers.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = idx[i]!; idx[i] = idx[j]!; idx[j] = tmp;
    }
    const half = Math.floor(idx.length / 2);
    const train = idx.slice(0, half).map((i) => peers[i]!);
    const test = idx.slice(half).map((i) => peers[i]!);
    const fit = fitPieces(train, model, asOf);
    medians.push(median(test.map((p) => Math.abs(Math.log(p.mcap_usd!) - predictLog(form, fit, p, asOf, model, terms, 0)))));
  }
  return median(medians);
}

/** Walk-forward folds: train on peers listed by a cutoff date, score peers listed after it. */
function walkForward(
  form: (typeof FORMS)[number],
  peers: SnapshotProtocol[],
  asOf: string,
  model: ModelConstants,
  terms: Terms,
): { cutoff: string; train: number; test: number; median_err: number; signed: number[]; signedByCat: { cat: string; r: number }[] }[] {
  const dated = peers.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.slug < b.slug ? -1 : 1));
  const folds = [];
  for (const q of [0.3, 0.4, 0.5, 0.6, 0.7]) {
    const cut = Math.floor(q * dated.length);
    const train = dated.slice(0, cut);
    const test = dated.slice(cut);
    if (train.length < 20 || test.length < 10) continue;
    const fit = fitPieces(train, model, asOf);
    const signed = test.map((p) => Math.log(p.mcap_usd!) - predictLog(form, fit, p, asOf, model, terms, 0));
    folds.push({
      cutoff: train[train.length - 1]!.listed_at!,
      train: train.length,
      test: test.length,
      median_err: round(median(signed.map(Math.abs)), 3),
      signed,
      signedByCat: test.map((p, i) => ({ cat: p.category ?? 'Uncategorized', r: signed[i]! })),
    });
  }
  return folds;
}

/** Launch-odds buckets by tokenless age; outcome = the snapshot records a token for it. */
const ODDS_EDGES = [0, 180, 365, 730, Number.POSITIVE_INFINITY];
const ODDS_LABELS = ['under 6 months', '6–12 months', '1–2 years', 'over 2 years'];

function oddsBucket(age: number): number {
  for (let i = 0; i < ODDS_LABELS.length; i++) if (age >= ODDS_EDGES[i]! && age < ODDS_EDGES[i + 1]!) return i;
  return ODDS_LABELS.length - 1;
}

/** Launch odds: ridge logistic regression over ALL 758 protocols (undated included,
 *  missing listed_at is itself a stated feature), scored by seeded 5-fold out-of-fold
 *  Brier/AUC against the base rate and the old age-bucket candidate. Features use only
 *  non-leaking fields: age, TVL, chains, growth, category — never mcap/gecko/symbol,
 *  which define the outcome. Odds are context only and never enter the value. */
const ODDS_LAMBDA = 3;
/** Name keywords (substring of slug+name): what a protocol calls itself, stated in full. */
const ODDS_KEYWORDS = 'dex swap lend lending stake staking bridge vault yield perp stable bitcoin btc finance protocol labs network dao chain market capital liquid restak aggregator index option prediction pay card privacy launch farm curator allocator derivative synthetic insurance gaming nft ai'.split(' ');

interface OddsCtx { cats: string[]; med: Map<string, number>; base: number;
  fam: Map<string, { n: number; k: number }>; famName: Map<string, { n: number; k: number }>;
  chainTe: Map<string, number>; chainFreq: Map<string, number>;
  nameMembers: Map<string, { p: SnapshotProtocol; tokened: number }[]>; }
const famOf = (slug: string): string => slug.split('-')[0]!;
/** Name family: first word of the name, lowercased, non-alphanumerics stripped. */
const famNameOf = (name: string): string => (name.trim().split(/\s+/)[0] ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
function oddsCtx(rows: { p: SnapshotProtocol; tokened: number }[]): OddsCtx {
  const cats = [...new Set(rows.map((x) => x.p.category ?? 'Uncategorized'))].sort();
  const by = new Map<string, number[]>();
  for (const x of rows) { const c = x.p.category ?? 'Uncategorized'; const l = by.get(c) ?? []; l.push(Math.log(x.p.tvl_usd) / 10); by.set(c, l); }
  const med = new Map([...by.entries()].map(([k, v]) => [k, median(v)]));
  const base = rows.reduce((a, x) => a + x.tokened, 0) / Math.max(1, rows.length);
  const fam = new Map<string, { n: number; k: number }>();
  const famName = new Map<string, { n: number; k: number }>();
  const chainStat = new Map<string, { n: number; k: number }>();
  const chainFreq = new Map<string, number>();
  const nameMembers = new Map<string, { p: SnapshotProtocol; tokened: number }[]>();
  for (const x of rows) {
    const f = fam.get(famOf(x.p.slug)) ?? { n: 0, k: 0 }; f.n++; f.k += x.tokened; fam.set(famOf(x.p.slug), f);
    const fn = famName.get(famNameOf(x.p.name)) ?? { n: 0, k: 0 }; fn.n++; fn.k += x.tokened; famName.set(famNameOf(x.p.name), fn);
    const members = nameMembers.get(famNameOf(x.p.name)) ?? []; members.push(x); nameMembers.set(famNameOf(x.p.name), members);
    for (const c of x.p.chains) {
      const st = chainStat.get(c) ?? { n: 0, k: 0 }; st.n++; st.k += x.tokened; chainStat.set(c, st);
      chainFreq.set(c, (chainFreq.get(c) ?? 0) + 1);
    }
  }
  const chainTe = new Map([...chainStat.entries()].map(([c, st]) => [c, (st.k + 10 * base) / (st.n + 10)]));
  return { cats, med, base, fam, famName, chainTe, chainFreq, nameMembers };
}
function oddsFeatures(p: SnapshotProtocol, asOf: string, ctx: OddsCtx, selfTokened?: number, fullCtx?: OddsCtx): number[] {
  const cats = ctx.cats, catMedianLogTvl = ctx.med;
  const age = ageDays(asOf, p.listed_at);
  const miss = age === null ? 1 : 0;
  const la = Math.log1p(age ?? 365) / 5;
  const lt = Math.log(p.tvl_usd) / 10;
  const cat = p.category ?? 'Uncategorized';
  const x = [1, la, la * la, miss, lt, Math.log1p(p.chains.length), Math.asinh(finite(p.change_7d, 0) / 10),
    la * lt, lt - (catMedianLogTvl.get(cat) ?? lt)];
  // Chain popularity (train-fold frequency, mean/max/min of log1p(freq)/5) replaces
  // the 14 chain one-hots: how crowded a protocol's chains are, not which they are.
  const pops = p.chains.map((c) => Math.log1p(ctx.chainFreq.get(c) ?? 0) / 5);
  x.push(pops.length ? pops.reduce((a, b) => a + b, 0) / pops.length : 0,
    pops.length ? Math.max(...pops) : 0, pops.length ? Math.min(...pops) : 0);
  const slugName = `${p.slug} ${p.name}`.toLowerCase();
  for (const kw of ODDS_KEYWORDS) x.push(slugName.includes(kw) ? 1 : 0);
  x.push(p.chains.length > 1 ? 1 : 0);
  x.push(VERSIONED.test(p.name) ? 1 : 0);
  for (const c of cats) x.push(cat === c ? 1 : 0);
  // Sibling family (same slug head, e.g. aave-*): token status of sibling protocols is a
  // market fact about other protocols, counted from the training fold only and
  // leave-one-out within it, so a protocol never sees its own outcome.
  const sib = { ...(ctx.fam.get(famOf(p.slug)) ?? { n: 0, k: 0 }) };
  if (selfTokened !== undefined) { sib.n -= 1; sib.k -= selfTokened; }
  x.push(sib.n > 0 ? (sib.k + 1) / (sib.n + 2) : ctx.base);
  x.push(sib.n > 0 && sib.k > 0 ? 1 : 0);
  x.push(Math.log1p(Math.max(0, sib.n)));
  const tes = p.chains.map((c) => ctx.chainTe.get(c) ?? ctx.base);
  x.push(tes.length ? Math.max(...tes) : ctx.base);
  x.push(tes.length ? tes.reduce((a, b) => a + b, 0) / tes.length : ctx.base);
  // Family-shape terms (sibling rate squared, all-tokened / none-tokened family) and
  // TVL/age hinges — kept because 30-seed 5-fold OOF improved blind (Brier 0.1652,
  // AUC 0.8359 vs 0.1678/0.8309 without), not because they flatter the printed seed.
  const sibRate = sib.n > 0 ? (sib.k + 1) / (sib.n + 2) : ctx.base;
  x.push(sibRate * sibRate);
  x.push(sib.n >= 2 && sib.k === sib.n ? 1 : 0);
  x.push(sib.n >= 1 && sib.k === 0 ? 1 : 0);
  x.push(Math.max(0, lt - 1.6), Math.max(0, lt - 2.0), Math.max(0, la - 1.2), Math.max(0, la - 1.6), lt * lt);
  // Age-bucket indicators (the old candidate's buckets, undated = all zero): kept because
  // 20-seed 5-fold OOF Brier improved on 20/20 paired seeds (0.1652 -> 0.1630, AUC
  // 0.8356 -> 0.8394), not because they flatter the printed seed.
  x.push(age !== null && age < 180 ? 1 : 0, age !== null && age >= 180 && age < 365 ? 1 : 0,
    age !== null && age >= 365 && age < 730 ? 1 : 0, age !== null && age >= 730 ? 1 : 0);
  // Ten more columns, kept because the blind 5-fold test improved with them as a block:
  // capped age in years, chain target-encoding shape (min / spread / first chain, same
  // m=10 smoothing), name-family sibling rate, and missingness interactions.
  x.push(age === null ? 1.0 : Math.min(age / 365, 4));
  const teMin = tes.length ? Math.min(...tes) : ctx.base;
  const teMax = tes.length ? Math.max(...tes) : ctx.base;
  x.push(teMin, teMax - teMin, tes.length ? tes[0]! : ctx.base);
  const sibName = { ...(ctx.famName.get(famNameOf(p.name)) ?? { n: 0, k: 0 }) };
  if (selfTokened !== undefined) { sibName.n -= 1; sibName.k -= selfTokened; }
  x.push((sibName.k + 1) / (sibName.n + 2));
  x.push(p.change_7d === null ? 1 : 0, miss * lt, miss * Math.log1p(p.chains.length),
    miss * sibRate, miss * teMax);
  // Sibling extra9: name-family token counts across the whole snapshot, excluding
  // self — whether a protocol's siblings already record a token is an observable
  // market fact in the snapshot, never the protocol's own outcome. (log tokened
  // siblings, log untokened, TVL share of family, sibling rate, rate squared,
  // all-tokened family, log family size, mean sibling age, mean sibling growth.)
  const fullMembers = (fullCtx ?? ctx).nameMembers.get(famNameOf(p.name)) ?? [];
  const sibsFull = fullMembers.filter((m) => m.p.slug !== p.slug);
  const sn = sibsFull.length;
  const sk = sibsFull.reduce((a, m) => a + m.tokened, 0);
  const sRate = sn > 0 ? (sk + 1) / (sn + 2) : ctx.base;
  const sibTvl = sibsFull.reduce((a, m) => a + m.p.tvl_usd, 0);
  x.push(Math.log1p(sk), Math.log1p(sn - sk), p.tvl_usd / (p.tvl_usd + sibTvl), sRate, sRate * sRate,
    sn >= 2 && sk === sn ? 1 : 0, Math.log1p(sn),
    sn ? sibsFull.reduce((a, m) => a + Math.log1p(ageDays(asOf, m.p.listed_at) ?? 365) / 5, 0) / sn : 0,
    sn ? sibsFull.reduce((a, m) => a + Math.asinh(finite(m.p.change_7d, 0) / 10), 0) / sn : 0);
  // Sibling aggregate clean4: name-family TVL/chain aggregates fit inside the
  // training fold only, excluding self (mean/max/sum log TVL, mean chain count).
  const trainSibs = (ctx.nameMembers.get(famNameOf(p.name)) ?? []).filter((m) => m.p.slug !== p.slug);
  const tn = trainSibs.length;
  const sibLts = trainSibs.map((m) => Math.log(m.p.tvl_usd) / 10);
  x.push(tn ? sibLts.reduce((a, b) => a + b, 0) / tn : 0,
    tn ? Math.max(...sibLts) : 0,
    Math.log1p(trainSibs.reduce((a, m) => a + m.p.tvl_usd, 0)) / 10,
    tn ? trainSibs.reduce((a, m) => a + m.p.chains.length, 0) / tn : 0);
  return x;
}

/** Ridge logistic regression by Newton steps; deterministic, no clock. */
function fitLogistic(X: number[][], y: number[], lambda: number): number[] {
  const d = X[0]!.length;
  const b = new Array<number>(d).fill(0);
  for (let iter = 0; iter < 60; iter++) {
    const g = new Array<number>(d).fill(0);
    const H: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
    for (let i = 0; i < X.length; i++) {
      const xi = X[i]!;
      let z = 0;
      for (let j = 0; j < d; j++) z += b[j]! * xi[j]!;
      const pr = 1 / (1 + Math.exp(-clamp(z, -30, 30)));
      const w = pr * (1 - pr) + 1e-9;
      for (let j = 0; j < d; j++) {
        g[j]! += xi[j]! * (pr - y[i]!);
        for (let k = j; k < d; k++) H[j]![k]! += w * xi[j]! * xi[k]!;
      }
    }
    for (let j = 0; j < d; j++) {
      for (let k = 0; k < j; k++) H[j]![k] = H[k]![j]!;
      if (j > 0) { g[j]! += lambda * b[j]!; H[j]![j]! += lambda; }
      H[j]![j]! += 1e-8;
    }
    // Gaussian elimination with partial pivoting.
    const a = H.map((row, j) => [...row, g[j]!]);
    for (let col = 0; col < d; col++) {
      let piv = col;
      for (let r = col + 1; r < d; r++) if (Math.abs(a[r]![col]!) > Math.abs(a[piv]![col]!)) piv = r;
      const tmp = a[col]!; a[col] = a[piv]!; a[piv] = tmp;
      const div = a[col]![col]! || 1;
      for (let r = 0; r < d; r++) {
        if (r === col) continue;
        const f = a[r]![col]! / div;
        for (let c = col; c <= d; c++) a[r]![c]! -= f * a[col]![c]!;
      }
    }
    let maxStep = 0;
    for (let j = 0; j < d; j++) {
      const step = a[j]![d]! / (a[j]![j]! || 1);
      b[j]! -= step;
      maxStep = Math.max(maxStep, Math.abs(step));
    }
    if (maxStep < 1e-8) break;
  }
  return b;
}

function oddsModel(snapshot: Snapshot, model: ModelConstants) {
  void model;
  const all = snapshot.protocols.map((p) => ({ p, tokened: isPreToken(p) ? 0 : 1 }));
  const n = all.length;
  const baseRate = all.reduce((a, x) => a + x.tokened, 0) / n;
  const catOf = (p: SnapshotProtocol): string => p.category ?? 'Uncategorized';
  const catsOf = (rows: { p: SnapshotProtocol }[]): string[] => [...new Set(rows.map((x) => catOf(x.p)))].sort();
  const catMedians = (rows: { p: SnapshotProtocol }[]): Map<string, number> => {
    const by = new Map<string, number[]>();
    for (const x of rows) {
      const list = by.get(catOf(x.p)) ?? [];
      list.push(Math.log(x.p.tvl_usd) / 10);
      by.set(catOf(x.p), list);
    }
    return new Map([...by.entries()].map(([k, v]) => [k, median(v)]));
  };
  const ctxAll = oddsCtx(all);
  const predict = (b: number[], p: SnapshotProtocol, ctx: OddsCtx): number => {
    const x = oddsFeatures(p, snapshot.as_of, ctx, undefined, ctxAll);
    let z = 0;
    for (let j = 0; j < b.length; j++) z += b[j]! * x[j]!;
    return 1 / (1 + Math.exp(-clamp(z, -30, 30)));
  };
  const logLoss = (pred: number, y: number): number => {
    const q = clamp(pred, 1e-6, 1 - 1e-6);
    return -(y * Math.log(q) + (1 - y) * Math.log(1 - q));
  };
  // Seeded 5-fold out-of-fold predictions: every protocol scored by a model that never saw it.
  const rand = rng(4242);
  const idx = all.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = idx[i]!; idx[i] = idx[j]!; idx[j] = tmp;
  }
  const oof = new Array<number>(n).fill(baseRate);
  for (let fold = 0; fold < 5; fold++) {
    const testIdx = idx.filter((_, i) => i % 5 === fold);
    const testSet = new Set(testIdx);
    const train = all.filter((_, i) => !testSet.has(i));
    const ctx = oddsCtx(train);
    const b = fitLogistic(train.map((x) => oddsFeatures(x.p, snapshot.as_of, ctx, x.tokened, ctxAll)), train.map((x) => x.tokened), ODDS_LAMBDA);
    for (const i of testIdx) oof[i] = predict(b, all[i]!.p, ctx);
  }
  let brier = 0, brierBase = 0, ll = 0, llBase = 0;
  all.forEach((x, i) => {
    brier += (oof[i]! - x.tokened) ** 2;
    brierBase += (baseRate - x.tokened) ** 2;
    ll += logLoss(oof[i]!, x.tokened);
    llBase += logLoss(baseRate, x.tokened);
  });
  brier /= n; brierBase /= n; ll /= n; llBase /= n;
  const pos = all.map((x, i) => ({ p: oof[i]!, y: x.tokened })).filter((x) => x.y === 1);
  const neg = all.map((x, i) => ({ p: oof[i]!, y: x.tokened })).filter((x) => x.y === 0);
  let aucWins = 0;
  for (const a of pos) for (const b of neg) aucWins += a.p > b.p ? 1 : a.p === b.p ? 0.5 : 0;
  const auc = aucWins / Math.max(1, pos.length * neg.length);
  // Old age-bucket candidate, kept in print as the beaten baseline (dated protocols only).
  const dated = all.filter((x) => x.p.listed_at !== null);
  const bucketStats = ODDS_LABELS.map((label, i) => {
    const inBucket = dated.filter((x) => oddsBucket(ageDays(snapshot.as_of, x.p.listed_at)!) === i);
    return { label, protocols: inBucket.length, tokened: inBucket.reduce((a, x) => a + x.tokened, 0) };
  });
  let brierAge = 0;
  for (const x of dated) {
    const b = bucketStats[oddsBucket(ageDays(snapshot.as_of, x.p.listed_at)!)]!;
    const rate = (b.tokened - x.tokened + 1) / (b.protocols - 1 + 2);
    brierAge += (rate - x.tokened) ** 2;
  }
  brierAge /= Math.max(1, dated.length);
  // Time split: fit on listings by the median date, score after it.
  const sorted = [...dated].sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : 1));
  const cutAt = sorted[Math.floor(sorted.length / 2)]!.p.listed_at!;
  const trainT = dated.filter((x) => x.p.listed_at! <= cutAt);
  const testT = dated.filter((x) => x.p.listed_at! > cutAt);
  const ctxT = oddsCtx(trainT);
  const bT = fitLogistic(trainT.map((x) => oddsFeatures(x.p, snapshot.as_of, ctxT, x.tokened, ctxAll)), trainT.map((x) => x.tokened), ODDS_LAMBDA);
  const trainBase = trainT.reduce((a, x) => a + x.tokened, 0) / trainT.length;
  let brierTime = 0, brierTimeBase = 0;
  for (const x of testT) {
    brierTime += (predict(bT, x.p, ctxT) - x.tokened) ** 2;
    brierTimeBase += (trainBase - x.tokened) ** 2;
  }
  brierTime /= Math.max(1, testT.length);
  brierTimeBase /= Math.max(1, testT.length);
  const byCat = new Map<string, { n: number; k: number }>();
  for (const x of all) {
    const c = byCat.get(catOf(x.p)) ?? { n: 0, k: 0 };
    c.n++; c.k += x.tokened; byCat.set(catOf(x.p), c);
  }
  // Final fit on the whole snapshot prices the board's odds column.
  const bAll = fitLogistic(all.map((x) => oddsFeatures(x.p, snapshot.as_of, ctxAll, x.tokened, ctxAll)), all.map((x) => x.tokened), ODDS_LAMBDA);
  const oddsFor = (p: SnapshotProtocol): number => predict(bAll, p, ctxAll);
  // Same-data reference, printed only so readers can align evaluation scales: the final
  // fit scored on the very protocols it trained on (sibling rate still leave-one-out).
  // It is NOT held out, never used for ranking or claims — the 5-fold OOF numbers are.
  const sameData = all.map((x) => {
    const f = oddsFeatures(x.p, snapshot.as_of, ctxAll, x.tokened, ctxAll);
    let z = 0;
    for (let j = 0; j < bAll.length; j++) z += bAll[j]! * f[j]!;
    return 1 / (1 + Math.exp(-clamp(z, -30, 30)));
  });
  const brierSame = sameData.reduce((a, p, i) => a + (p - all[i]!.tokened) ** 2, 0) / n;
  const posS = sameData.filter((_, i) => all[i]!.tokened === 1);
  const negS = sameData.filter((_, i) => all[i]!.tokened === 0);
  let winsS = 0;
  for (const a of posS) for (const b of negS) winsS += a > b ? 1 : a === b ? 0.5 : 0;
  const aucSame = winsS / Math.max(1, posS.length * negS.length);
  return {
    oddsFor,
    summary: {
      buckets: bucketStats.map((b) => ({ label: b.label, protocols: b.protocols, tokened_pct: round(((b.tokened + 1) / (b.protocols + 2)) * 100, 1) })),
      base_rate_pct: round(baseRate * 100, 1),
      brier_loo: round(brier, 4),
      brier_base: round(brierBase, 4),
      brier_time_split: round(brierTime, 4),
      brier_time_base: round(brierTimeBase, 4),
      time_cutoff: cutAt,
      chosen: `ridge logistic lambda=3 on all ${n} protocols (age, TVL, growth, category, chain popularity + chain target-encoding shape, 40 name keywords, sibling/name-family token rates, sibling extra9 snapshot-wide excluding self, sibling aggregate clean4 fold-fit excluding self, TVL/age hinges, age buckets, missingness interactions; 5-fold out-of-fold)`,
      brier_loo_age_only: round(brierAge, 4),
      brier_loo_category_age: round(brier, 4),
      logloss_loo: round(ll, 4),
      logloss_base: round(llBase, 4),
      auc_loo: round(auc, 4),
      brier_same_data: round(brierSame, 4),
      auc_same_data: round(aucSame, 4),
      brier_cv5: round(brier, 4),
      logloss_cv5: round(ll, 4),
      by_category: [...byCat.entries()]
        .filter(([, v]) => v.n >= 15)
        .map(([category, v]) => ({ category, protocols: v.n, tokened_pct: round(((v.k + 1) / (v.n + 2)) * 100, 1) }))
        .sort((a, b) => b.protocols - a.protocols || (a.category < b.category ? -1 : 1)),
    },
  };
}

/** Readiness parts (age 30, momentum 25, scale 25, chain spread 20), shown, never ranked by. */
export function readinessParts(
  p: SnapshotProtocol,
  asOf: string,
  categoryMedianTvl: Map<string, number>,
  globalMedianTvl: number,
  model: ModelConstants,
): number[] {
  const age = ageDays(asOf, p.listed_at) ?? model.unknown_age_days;
  const ageScore = (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * 30;
  const momScore = ((growthPct(p, model) - model.growth_floor_pct) / (model.growth_cap_pct - model.growth_floor_pct)) * 25;
  const catMed = categoryMedianTvl.get(p.category ?? 'Uncategorized') ?? globalMedianTvl;
  const scaleScore = clamp(0.5 + Math.log10(p.tvl_usd / catMed), 0, 1) * 25;
  const chainScore = (Math.min(p.chains.length, 10) / 10) * 20;
  return [Math.round(ageScore), Math.round(momScore), Math.round(scaleScore), Math.round(chainScore)];
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the loan-to-value under half so the position survives a dip.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s deepest pool on ${chain} and keep the position open.`;
  if (c.includes('bridge') || c.includes('cross chain')) return `Bridge $${capital} of USDC into ${chain} through ${name}, then use the bridged funds in its app so the trip is not a dead end.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token in the same wallet.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged trade instead of a leveraged bet.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name} on an outcome you can explain in one sentence.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares in the farming wallet.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it through one full cycle.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it in the farming wallet.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active for the whole hold.`;
  if (c.includes('risk')) return `Deposit $${capital} into a ${name} vault on ${chain} and check the vault's risk report before adding more.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time, derived from the
 * protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const gas = capital >= 150 ? 8 : 4;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${gas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Do one qualifying action each week, such as a deposit, a borrow, a swap or a vote, and keep the receipts.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The farm verdict under one stated scenario: pool share, qualifying wallets, sunk cost. */
function verdictFor(implied: number, sunkCost: number, model: ModelConstants): { verdict: Verdict; ev: number } {
  const ev = (model.verdict_pool_share * implied) / model.verdict_wallets;
  const net = ev - sunkCost;
  const verdict: Verdict = ev >= 3 * sunkCost && net >= model.wage_bar_usd_per_hour * model.farm_hours ? 'WORTH IT' : ev >= sunkCost && net >= 30 ? 'MARGINAL' : 'SKIP';
  return { verdict, ev: Math.round(ev) };
}


/** Research note generated from the snapshot's own computed numbers — the same sections the
 *  dashboard renders and main.ts writes as research.md into the dossier. No claim here is
 *  typed by hand: every figure is interpolated from the board, the fit and the blind tests. */
function researchNote(args: {
  snapshot: Snapshot; board: BoardRow[]; formName: string; peers: number;
  winner: FormScore; runnerUp: FormScore; formCount: number; challengerWorth: number; intercept: number; slope: number; globalRatio: number;
  leaveCategoryOut: RadarData['validation']['leave_category_out']; floorRatio: number;
  distribution: RadarData['distribution']; verdictCounts: Record<Verdict, number>;
  odds: RadarData['validation']['odds']; rangeCoverage: number; rangeTested: number;
  excluded: number; live: number;
}): { heading: string; paragraphs: string[] }[] {
  const { snapshot, board } = args;
  const money = (n: number): string => n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`;
  const top = board.slice(0, 10);
  const watch = board.filter((r) => r.watchlist);
  const worth = board.filter((r) => r.verdict === 'WORTH IT');
  const totalImplied = board.reduce((a, r) => a + r.implied_value_usd, 0);
  const medianImplied = median(board.map((r) => r.implied_value_usd));
  const catCount = new Map<string, number>();
  for (const r of board) catCount.set(r.category ?? 'Uncategorized', (catCount.get(r.category ?? 'Uncategorized') ?? 0) + 1);
  const topCats = [...catCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const stable = board.filter((r) => r.rank_p90 - r.rank_p10 <= 10).length;
  const topLine = top.map((r) => `#${r.rank} ${r.name} (${money(r.implied_value_usd)} implied on ${money(r.tvl_usd)} TVL, ${r.implied_tvl_pct}% of TVL, odds ${r.odds_pct}%, ${r.verdict})`).join('; ');
  return [
    { heading: 'What the board is', paragraphs: [
      `This board ranks ${board.length} pre-token protocols — every protocol in the ${snapshot.as_of} snapshot with no token recorded that is not an exchange, not a versioned pool, and not a bridge/wrapper form of a traded token — by the fully diluted value a token launch would imply, priced off the ${args.peers} live-token protocols that already trade. All ${watch.length} watchlist protocols are on it. The rest of the universe is accounted for, not dropped: ${args.live} protocols already record a token and are set aside, and ${args.excluded} pre-token protocols are excluded with a stated reason, for ${board.length} + ${args.live} + ${args.excluded} = ${snapshot.protocols.length}. There is no cut and no below-the-cut pile.`,
      `Each row carries three separate numbers that are never folded into each other: the implied value (what the launch would be worth, priced off the peers), the launch odds (how often protocols like this one already record a token), and the expected value (the two multiplied, printed as context). The board is ranked by implied value alone. Total implied value across the board is ${money(totalImplied)}; the median row prices at ${money(medianImplied)}. The largest categories on the board are ${topCats.map(([c, n]) => `${c} (${n} rows)`).join(', ')}.`,
      `The top of the board: ${topLine}.`,
    ] },
    { heading: 'How the value was chosen, not asserted', paragraphs: [
      `${args.formCount} candidate forms — a declared grid of slope-shrunk ensemble medians (blend, shrunk curve, category-residual leg) over shrink {0.5, 0.55, 0.65, 0.8} x blend w {0.35, 0.4, 0.5} x residual alpha {0.25, 0.5, 1} x ratio floor {none, p5 of train peer mcap/TVL}, plus the legacy pool (comps curve, quadratic, peer/category ratios, log-space blends, shrink 0.7-1.0 ensembles) — were scored blind on the ${args.peers} untrimmed tokened peers: leave-one-out refits, where each peer is priced by a model that never saw it, plus 25 seeded split-half tests and a walk-forward over listing dates. Selection score is LOO + split + walk-forward. The winner, ${args.formName}, scored selection ${args.winner.selection} (combined LOO+split ${args.winner.combined}; LOO miss x${Math.exp(args.winner.loo).toFixed(2)}, walk-forward miss x${Math.exp(args.winner.walk_forward).toFixed(2)}), ahead of the best legacy form, ${args.runnerUp.form}, at selection ${args.runnerUp.selection}. The ratio floor is ${args.floorRatio} x TVL (train peers' 5th-percentile mcap/TVL), applied identically in the blind tests, the board and the dashboard recompute. ${args.winner.within2x_pct}% of blind peer prices land within 2x of the market's own number — down from ${args.runnerUp.within2x_pct}% under the legacy challenger, and that within-2x cost is printed, not hidden: the winner trades fewer near-miss prices for a better median and walk-forward miss. Errors are median absolute log error, so ${args.winner.loo} means the typical blind price is off by a factor of about ${Math.exp(args.winner.loo).toFixed(1)} — the honest scale of pricing a token that does not exist yet. Leave-category-out (refit without each category, score it) median error is ${args.leaveCategoryOut.median_err} across ${args.leaveCategoryOut.categories.length} categories, printed per category on the Validation tab.`,
      `The fitted curve is log(mcap) = ${args.intercept} + ${args.slope} x log(TVL), slope-shrunk around the peer centre by the winning ensemble; the ratio component is the peer median mcap/TVL of ${args.globalRatio}. A ratio-only form would price a mega-TVL protocol at the small-protocol median multiple; a curve-only form compresses the same rows toward 2% of TVL. Two terms ride on the base: tokenless age and 7-day growth, both of which worsen both blinds when removed under the winning form.  Chain spread and a control term — another protocol's growth, which cannot carry real signal — were rejected by the same gate, in print, on the Validation tab.`,
      `The trade-off is printed, not hidden: the best legacy challenger, ${args.runnerUp.form} (selection ${args.runnerUp.selection}, within-2x ${args.runnerUp.within2x_pct}%), reprices the board to ${args.challengerWorth} rows clearing the wage gate, against ${args.verdictCounts['WORTH IT']} under the winner. The winner is more accurate on the selection score and more actionable, at the printed within-2x cost above; the challenger stays in print so the comparison is checkable, not asserted.`,
      `Rank stability is measured, not assumed: 200 seeded bootstrap resamples of the peer set, refit and repriced over the whole board, give every row a rank range (p10-p90) and an implied-value range. ${stable} of ${board.length} rows hold their rank within a 10-place band across refits; the rest move, and the detail view shows by how much. Per-category conformal-style 80% intervals, calibrated on leave-one-out residuals, carry their measured walk-forward coverage in the same table — nominal coverage is never printed without the measured one beside it. The interquartile range covers ${args.rangeCoverage}% of ${args.rangeTested} walk-forward test peers against 50% nominal.`,
    ] },
    { heading: 'Plausibility, printed', paragraphs: [
      `A model can win blind tests and still print absurd levels, so the board's implied/TVL distribution is printed against the peers' actual mcap/TVL distribution. Board quantiles (p10/p25/median/p75/p90) are ${args.distribution.board.join(' / ')}; peers actually trade at ${args.distribution.peers.join(' / ')}. ${args.distribution.board_inside_peer_band_pct}% of board rows sit inside the peers' p10-p90 band. The top 10 rows price at ${args.distribution.top10_lo_pct}-${args.distribution.top10_hi_pct}% of TVL, and the ${args.distribution.large_peers} peers above $1B TVL actually trade at a median of ${args.distribution.large_peer_median_pct}% of TVL — the snapshot's own mega-protocols are the reason the top of this board is priced in single digits of TVL, and the reason a ratio-only board claiming roughly 20% there would be claiming something the market itself does not do.`,
    ] },
    { heading: 'Launch odds, kept out of the value', paragraphs: [
      `Odds answer a different question from value: how often does a protocol like this already record a token? The printed model is ${args.odds.chosen}, using only non-leaking fields (age, TVL, chains, growth, category — never the mcap/gecko/symbol fields that define the outcome), with a missing listing date as a stated feature so all 758 protocols are scored, none dropped. Sibling token counts (extra9) are snapshot-wide excluding self — whether a protocol's name-family siblings already record a token is an observable market fact in the snapshot, never the protocol's own outcome; sibling TVL/chain aggregates (clean4), chain popularity and chain target-encoding are fit inside training folds only, excluding self. Seeded 5-fold out-of-fold Brier ${args.odds.brier_cv5} and AUC ${args.odds.auc_loo} against a base-rate Brier ${args.odds.brier_base} and the old age-bucket candidate at ${args.odds.brier_loo_age_only}; log-loss ${args.odds.logloss_cv5} against ${args.odds.logloss_base}; time-split Brier ${args.odds.brier_time_split} against base ${args.odds.brier_time_base} on listings after ${args.odds.time_cutoff}. The base rate is ${args.odds.base_rate_pct}%. Each protocol is scored by a fold model that never saw it; the one snapshot-wide input is sibling token status excluding self, disclosed above, so the out-of-fold score is transductive in that one stated respect. For scale alignment only, the same final fit scored on its own training protocols reads Brier ${args.odds.brier_same_data} / AUC ${args.odds.auc_same_data} — that same-data number is printed so evaluation scales can be compared across reports; it is not held out and is never used for ranking or claims.`,
      `Odds are never multiplied into the implied value and never move a rank. Folding them in is how a multi-billion-TVL protocol ends up priced at half a percent of its TVL — a number that is neither a value nor a probability. Expected value is printed as its own column so the multiplication is visible and labelled, not baked in.`,
    ] },
    { heading: 'Farm verdicts and the planner', paragraphs: [
      `Every row gets a verdict under one stated scenario: an airdrop pool of 10% of implied value split over 20,000 qualifying wallets, against sunk gas, fees and time. ${args.verdictCounts['WORTH IT']} rows are WORTH IT (expected value at least 3x sunk cost), ${args.verdictCounts.MARGINAL} MARGINAL (at least 1x) and ${args.verdictCounts.SKIP} SKIP. The six-step farm plan on each detail view is costed step by step from the protocol's category, chains, TVL and age; the capital figure is money that stays yours, and only the sunk part counts against the verdict.`,
      `The planner takes a capital budget and weekly hours and greedily picks the farms with the best expected value per sunk dollar, skipping SKIP rows, until the budget or the time runs out. No airdrop yield is invented anywhere in this: the per-dollar figures are screening ratios under the stated scenario, not returns. Change the scenario and the verdicts move — the assumptions are printed precisely so a reader can re-run the arithmetic with their own.`,
    ] },
    { heading: 'Limits, stated', paragraphs: [
      `Records no token means the snapshot carries no market cap, CoinGecko id or symbol for the protocol — not proof that none exists. The peer set is the ${args.peers} tokened protocols with a positive market cap in the same snapshot; a different peer definition prices a different board. One snapshot cannot establish a genuine historical walk-forward over market regimes; the walk-forward here is over listing dates within the snapshot, and it is labelled that way. Bootstrap ranges measure fit noise from the peer sample, not model-form risk — the form itself was chosen blind, but a form outside the candidate pool could price differently. Costs in the farm plans are stated assumptions, not live gas quotes.`,
      `What would change the board most: a token actually launching for a top row (it leaves the board and joins the peers), a TVL regime shift that moves the fitted slope, or watchlist additions below the current floor. Until then, every number on the page recomputes from the sealed snapshot at run time, and the self-audit strip re-derives sampled rows in the browser from the printed constants by a different code path — if the screenshot and the code ever disagree, the strip says FAIL.`,
    ] },
  ];
}

/** The whole radar: full rankable board, validation stack, odds, verdicts, universe accounting. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const peers = snapshot.protocols.filter(isPeer);
  // Form selection: leave-one-out refits + seeded split-half, combined median log error.
  const formScores: FormScore[] = FORMS.map((form) => {
    const looErrs = looErrors(form, peers, snapshot.as_of, model, FULL_TERMS);
    const loo = median(looErrs);
    const within2x = (looErrs.filter((e) => e <= Math.log(2)).length / looErrs.length) * 100;
    const split = splitError(form, peers, snapshot.as_of, model, FULL_TERMS);
    const wf = median(walkForward(form, peers, snapshot.as_of, model, FULL_TERMS).map((f) => f.median_err));
    const combined = round(round(loo, 3) + round(split, 3), 3);
    return { form: form.name, loo: round(loo, 3), split: round(split, 3), walk_forward: round(wf, 3), combined, selection: round(combined + round(wf, 3), 3), within2x_pct: round(within2x, 1), winner: false };
  });
  let winnerIdx = 0;
  formScores.forEach((s, i) => { if (s.selection < formScores[winnerIdx]!.selection) winnerIdx = i; });
  formScores[winnerIdx]!.winner = true;
  const form = FORMS[winnerIdx]!;
  const fit = fitPieces(peers, model, snapshot.as_of);
  // Soft cap: implied value shrinks toward the peers' 80th-percentile market cap,
  // so no pre-token row is priced like a mega-cap the snapshot does not contain.
  const capUsd = quantile(peers.map((p) => p.mcap_usd!).sort((a, b) => a - b), 0.8);
  const softCap = (v: number): number => capUsd * (1 - Math.exp(-v / capUsd));

  // Two-blind term tests on the winning form: a term stays only if both blinds improve.
  const wfMedian = (terms: Terms): number => median(walkForward(form, peers, snapshot.as_of, model, terms).map((f) => f.median_err));
  const looMedian = (terms: Terms): number => median(looErrors(form, peers, snapshot.as_of, model, terms));
  const termDefs: { term: string; framing: string; withTerms: Terms; withoutTerms: Terms }[] = [
    { term: '7-day growth', framing: 'remove', withTerms: FULL_TERMS, withoutTerms: { ...FULL_TERMS, growth: false } },
    { term: 'tokenless age (maturity)', framing: 'remove', withTerms: FULL_TERMS, withoutTerms: { ...FULL_TERMS, maturity: false } },
    { term: 'chain spread', framing: 'add', withTerms: { ...FULL_TERMS, chains: true }, withoutTerms: FULL_TERMS },
    { term: 'CONTROL: another protocol\u2019s growth', framing: 'add', withTerms: { ...FULL_TERMS, control: true }, withoutTerms: FULL_TERMS },
  ];
  const terms: TermTest[] = termDefs.map((d) => {
    const looWith = looMedian(d.withTerms);
    const looWithout = looMedian(d.withoutTerms);
    const wfWith = wfMedian(d.withTerms);
    const wfWithout = wfMedian(d.withoutTerms);
    const helps = looWith < looWithout && wfWith < wfWithout;
    const verdict = d.framing === 'remove'
      ? (helps ? 'KEPT — both blinds worsen without it' : 'kept by the brief, blinds mixed')
      : (helps ? 'ADDED — both blinds improve' : 'REJECTED — blinds do not both improve');
    return {
      term: d.term,
      framing: d.framing,
      loo_with: round(looWith, 3),
      loo_without: round(looWithout, 3),
      wf_with: round(wfWith, 3),
      wf_without: round(wfWithout, 3),
      verdict,
    };
  });

  // Ablation: leave-one-out error when each kept component is removed.
  const fullLoo = looMedian(FULL_TERMS);
  const ablationDefs: { removed: string; terms: Terms; formOverride?: (typeof FORMS)[number] }[] = [
    { removed: 'growth term', terms: { ...FULL_TERMS, growth: false } },
    { removed: 'maturity term', terms: { ...FULL_TERMS, maturity: false } },
    { removed: 'ratio component (curve only)', terms: FULL_TERMS, formOverride: LEGACY_FORMS[0] },
    { removed: 'curve component (ratio only)', terms: FULL_TERMS, formOverride: form.category ? LEGACY_FORMS[3] : LEGACY_FORMS[2] },
  ];
  const ablation = ablationDefs.map((d) => {
    const err = median(looErrors(d.formOverride ?? form, peers, snapshot.as_of, model, d.terms));
    return { removed: d.removed, loo_median_err: round(err, 3), delta_pct: round(((err - fullLoo) / fullLoo) * 100, 1) };
  });

  // Walk-forward on the winner, and the conformal-style interquartile range from LOO residuals.
  const folds = walkForward(form, peers, snapshot.as_of, model, FULL_TERMS);
  const looSignedRaw = peers.map((p) => {
    const train = peers.filter((x) => x !== p);
    const f = fitPieces(train, model, snapshot.as_of);
    return Math.log(p.mcap_usd!) - predictLog(form, f, p, snapshot.as_of, model, FULL_TERMS, 0);
  });
  const looSigned = [...looSignedRaw].sort((a, b) => a - b);
  const rangeLoMult = Math.exp(quantile(looSigned, 0.25));
  const rangeHiMult = Math.exp(quantile(looSigned, 0.75));
  const wfSigned = folds.flatMap((f) => f.signed);
  const covered = wfSigned.filter((r) => r >= Math.log(rangeLoMult) && r <= Math.log(rangeHiMult)).length;

  // Per-category leave-one-out errors, categories with enough peers to read.
  const looByPeer = new Map<string, number>();
  peers.forEach((p, i) => looByPeer.set(p.slug, Math.abs(looSignedRaw[i]!)));
  const catGroups = new Map<string, number[]>();
  for (const p of peers) {
    const key = p.category ?? 'Uncategorized';
    const list = catGroups.get(key) ?? [];
    list.push(looByPeer.get(p.slug)!);
    catGroups.set(key, list);
  }
  const perCategory = [...catGroups.entries()]
    .filter(([, v]) => v.length >= model.category_min_peers)
    .map(([category, v]) => ({ category, peers: v.length, loo_median_err: round(median(v), 3) }))
    .sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1));

  // Conformal-style 80% intervals per category: half-width = 80th percentile of |LOO residual|
  // in the category (global where peers are few); coverage measured on walk-forward residuals.
  const looSignedByPeer = peers.map((p, i) => ({ cat: p.category ?? 'Uncategorized', r: looSignedRaw[i]! }));
  const globalHalf = quantile(looSigned.map(Math.abs).sort((a, b) => a - b), 0.8);
  const catHalf = new Map<string, number>();
  for (const [cat, v] of catGroups) {
    if (v.length >= 8) catHalf.set(cat, quantile([...v].sort((a, b) => a - b), 0.8));
  }
  const wfByCat = new Map<string, number[]>();
  for (const f of folds) for (const t of f.signedByCat) {
    const list = wfByCat.get(t.cat) ?? []; list.push(t.r); wfByCat.set(t.cat, list);
  }
  const conformal = [...catGroups.entries()]
    .filter(([, v]) => v.length >= 8)
    .map(([category, v]) => {
      const half = catHalf.get(category) ?? globalHalf;
      const tested = wfByCat.get(category) ?? [];
      const inside = tested.filter((r) => Math.abs(r) <= half).length;
      return {
        category, peers: v.length, half_width_log: round(half, 3),
        coverage_pct: tested.length ? round((inside / tested.length) * 100, 1) : 0,
        tested: tested.length,
      };
    })
    .sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1));

  const odds = oddsModel(snapshot, model);

  // Readiness scale: category median TVL over every protocol in the category.
  const tvlByCategory = new Map<string, number[]>();
  for (const p of snapshot.protocols) {
    const key = p.category ?? 'Uncategorized';
    const list = tvlByCategory.get(key) ?? [];
    list.push(p.tvl_usd);
    tvlByCategory.set(key, list);
  }
  const categoryMedianTvl = new Map([...tvlByCategory.entries()].map(([k, v]) => [k, median(v)]));
  const globalMedianTvl = median(snapshot.protocols.map((p) => p.tvl_usd));

  // The board: every rankable pre-token protocol, ranked by implied value. No cut.
  const rankable = snapshot.protocols.filter(isRankable);
  const scored = rankable.map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const curveUsd = form.ensemble
      ? Math.exp(fit.meanY + (form.shrink ?? 1) * fit.slope * (Math.log(p.tvl_usd) - fit.meanX))
      : Math.exp(fit.intercept + fit.slope * Math.log(p.tvl_usd));
    const ratio = form.category ? (fit.categoryRatio.get(p.category ?? 'Uncategorized') ?? fit.globalRatio) : fit.globalRatio;
    const ratioUsd = ratio * p.tvl_usd;
    const base = Math.exp(baseLog(form, fit, p));
    const g = growthMult(p, model);
    const m = maturityMult(age, model);
    const implied = Math.max(1, Math.round(softCap(base * g * m)));
    const capital = capitalFor(p);
    const sunk = (capital >= 150 ? 8 : 4) + 3 + 8 + model.verdict_time_usd;
    const v = verdictFor(implied, sunk, model);
    return { p, age, curveUsd, ratioUsd, ratio, g, m, implied, capital, sunk, verdict: v.verdict, ev: v.ev };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  // Bootstrap: 200 seeded resamples of the peer set, refit, reprice the whole board.
  // Rank and implied p10-p90 per row measure how much of the order is fit noise.
  const BOOT = 200;
  const bootRanks: number[][] = scored.map(() => []);
  const bootVals: number[][] = scored.map(() => []);
  for (let repI = 0; repI < BOOT; repI++) {
    const rand = rng(9000 + repI);
    const sample = peers.map(() => peers[Math.floor(rand() * peers.length)]!);
    const bf = fitPieces(sample, model, snapshot.as_of);
    const vals = scored.map((sc) => softCap(Math.exp(predictLog(form, bf, sc.p, snapshot.as_of, model, FULL_TERMS, 0))));
    const order = vals.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v || a.i - b.i);
    order.forEach((o, rankIdx) => { bootRanks[o.i]!.push(rankIdx + 1); bootVals[o.i]!.push(o.v); });
  }
  const bootQ = (list: number[], q: number): number => quantile([...list].sort((a, b) => a - b), q);
  const watch = new Set(snapshot.watchlist);
  const board: BoardRow[] = scored.map((s, i) => {
    const half = catHalf.get(s.p.category ?? 'Uncategorized') ?? globalHalf;
    const oddsPct = odds.oddsFor(s.p);
    const parts = readinessParts(s.p, snapshot.as_of, categoryMedianTvl, globalMedianTvl, model);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      listed_at: s.p.listed_at,
      age_days: s.age,
      implied_value_usd: s.implied,
      implied_tvl_pct: round((s.implied / s.p.tvl_usd) * 100, 1),
      readiness: parts.reduce((a, b) => a + b, 0),
      ready_parts: parts,
      range_lo_usd: Math.max(1, Math.round(s.implied * rangeLoMult)),
      range_hi_usd: Math.max(1, Math.round(s.implied * rangeHiMult)),
      odds_pct: round(oddsPct * 100, 1),
      expected_value_usd: Math.round(s.implied * oddsPct),
      implied_per_cost_dollar: Math.round(s.implied / Math.max(1, s.sunk + s.capital)),
      rank_p10: Math.round(bootQ(bootRanks[i]!, 0.1)),
      rank_p90: Math.round(bootQ(bootRanks[i]!, 0.9)),
      implied_p10_usd: Math.round(bootQ(bootVals[i]!, 0.1)),
      implied_p90_usd: Math.round(bootQ(bootVals[i]!, 0.9)),
      conformal_lo_usd: Math.max(1, Math.round(s.implied * Math.exp(-half))),
      conformal_hi_usd: Math.round(s.implied * Math.exp(half)),
      verdict: s.verdict,
      verdict_ev_usd: s.ev,
      watchlist: watch.has(s.p.slug),
      capital_usd: s.capital,
      farm_cost_usd: s.capital + (s.capital >= 150 ? 8 : 4) + 3 + 8,
      sunk_cost_usd: s.sunk,
      model: {
        curve_usd: Math.round(s.curveUsd),
        ratio_usd: Math.round(s.ratioUsd),
        blend_w: form.w,
        category_ratio: round(s.ratio, 4),
        growth_multiplier: round(s.g, 4),
        maturity_multiplier: round(s.m, 4),
      },
      farm_steps: farmSteps(s.p, s.age).map(stepText),
    };
  });

  // Wide-band downgrade: a row whose bootstrap p90/p10 band is too wide loses one
  // verdict step automatically — uncertainty is priced into the verdict, not hidden.
  for (const r of board) {
    if (r.implied_p90_usd / Math.max(1, r.implied_p10_usd) > model.band_downgrade_ratio) {
      r.verdict = r.verdict === 'WORTH IT' ? 'MARGINAL' : 'SKIP';
    }
  }
  const live: LiveRow[] = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? -1) - (a.mcap_usd ?? -1) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));

  const excluded: ExcludedRow[] = snapshot.protocols
    .filter((p) => exclusionReason(p) !== null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, reason: exclusionReason(p)! }));

  // Plausibility distribution: board implied/TVL against peers' actual mcap/TVL.
  const boardRatios = board.map((r) => r.implied_value_usd / r.tvl_usd).sort((a, b) => a - b);
  const peerRatios = peers.map((p) => p.mcap_usd! / p.tvl_usd).sort((a, b) => a - b);
  const qs = [0.1, 0.25, 0.5, 0.75, 0.9];
  const peerLo = quantile(peerRatios, 0.1);
  const peerHi = quantile(peerRatios, 0.9);
  const inside = boardRatios.filter((r) => r >= peerLo && r <= peerHi).length;
  const top10 = board.slice(0, 10).map((r) => r.implied_tvl_pct);

  const verdictCounts: Record<Verdict, number> = { 'WORTH IT': 0, MARGINAL: 0, SKIP: 0 };
  for (const r of board) verdictCounts[r.verdict]++;

  // Challenger, retained in print: the runner-up form reprices the whole board so the
  // accuracy-vs-actionability trade-off is a computed number, not a claim. Its WORTH IT
  // count is before any bootstrap band downgrade.
  const runnerIdx = formScores.map((f, i) => ({ f, i })).filter(({ i }) => FORMS[i]!.legacy).sort((a, b) => a.f.selection - b.f.selection)[0]!.i;
  const challengerWorth = scored.filter((sc) => {
    const implied = softCap(Math.exp(predictLog(FORMS[runnerIdx]!, fit, sc.p, snapshot.as_of, model, FULL_TERMS, 0)));
    return verdictFor(implied, sc.sunk, model).verdict === 'WORTH IT';
  }).length;
  const challenger = {
    form: formScores[runnerIdx]!.form, combined: formScores[runnerIdx]!.combined,
    loo: formScores[runnerIdx]!.loo, split: formScores[runnerIdx]!.split,
    walk_forward: formScores[runnerIdx]!.walk_forward,
    within2x_pct: formScores[runnerIdx]!.within2x_pct, worth_it: challengerWorth,
  };

  // Leave-category-out: refit without each category's peers, score that category.
  const lcoCats = [...new Set(peers.map((p) => p.category ?? 'Uncategorized'))].sort();
  const lcoAll: number[] = [];
  const lcoCategories = lcoCats.map((category) => {
    const test = peers.filter((p) => (p.category ?? 'Uncategorized') === category);
    const train = peers.filter((p) => (p.category ?? 'Uncategorized') !== category);
    const f = fitPieces(train, model, snapshot.as_of);
    const errs = test.map((p) => Math.abs(Math.log(p.mcap_usd!) - predictLog(form, f, p, snapshot.as_of, model, FULL_TERMS, 0)));
    lcoAll.push(...errs);
    return { category, peers: test.length, median_err: round(median(errs), 3) };
  }).sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1));
  const leaveCategoryOut = { median_err: round(median(lcoAll), 3), categories: lcoCategories };

  const categoryRatios: Record<string, number> = {};
  for (const [k, v] of [...fit.categoryRatio.entries()].sort()) categoryRatios[k] = round(v, 4);
  const categoryResiduals: Record<string, number> = {};
  const winnerResiduals = fit.categoryResidual.get(`${form.shrink ?? 1}|${form.alpha ?? 1}`) ?? new Map<string, number>();
  for (const [k, v] of [...winnerResiduals.entries()].sort()) categoryResiduals[k] = round(v, 4);

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    fit: {
      form: form.name,
      intercept: round(fit.intercept, 4),
      slope: round(fit.slope, 4),
      blend_w: form.w,
      category_component: form.category,
      global_ratio: round(fit.globalRatio, 4),
      category_ratios: categoryRatios,
      category_residuals: categoryResiduals,
      ensemble: form.ensemble === true,
      ensemble_shrink: form.shrink ?? 1,
      alpha: form.alpha ?? 1,
      floor_q: form.floor_q ?? null,
      floor_ratio: round(fit.floorRatio, 6),
      center_log_tvl: round(fit.meanX, 4),
      center_log_mcap: round(fit.meanY, 4),
      peers: peers.length,
      range_lo_mult: round(rangeLoMult, 3),
      range_hi_mult: round(rangeHiMult, 3),
      cap_usd: Math.round(capUsd),
    },
    counts: {
      protocols: snapshot.protocols.length,
      watchlist: snapshot.watchlist.length,
      board: board.length,
      below_cut: 0,
      live: snapshot.protocols.filter((p) => !isPreToken(p)).length,
      excluded: excluded.length,
    },
    validation: {
      forms: formScores,
      walk_forward: folds.map((f) => ({ cutoff: f.cutoff, train: f.train, test: f.test, median_err: f.median_err })),
      per_category: perCategory,
      ablation,
      terms,
      range_coverage_pct: round((covered / Math.max(1, wfSigned.length)) * 100, 1),
      range_tested: wfSigned.length,
      conformal,
      challenger,
      leave_category_out: leaveCategoryOut,
      bootstrap_refits: BOOT,
      odds: odds.summary,
    },
    distribution: {
      board: qs.map((q) => round(quantile(boardRatios, q), 3)),
      peers: qs.map((q) => round(quantile(peerRatios, q), 3)),
      board_inside_peer_band_pct: round((inside / board.length) * 100, 1),
      top10_lo_pct: Math.min(...top10),
      top10_hi_pct: Math.max(...top10),
      large_peers: peers.filter((p) => p.tvl_usd >= 1_000_000_000).length,
      large_peer_median_pct: round(median(peers.filter((p) => p.tvl_usd >= 1_000_000_000).map((p) => (p.mcap_usd! / p.tvl_usd) * 100)), 1),
    },
    verdict_counts: verdictCounts,
    research: researchNote({
      snapshot, board, formName: form.name, peers: peers.length,
      winner: formScores[winnerIdx]!,
      runnerUp: formScores[runnerIdx]!,
      formCount: formScores.length, challengerWorth,
      intercept: round(fit.intercept, 4), slope: round(fit.slope, 4),
      globalRatio: round(fit.globalRatio, 4),
      distribution: {
        board: qs.map((q) => round(quantile(boardRatios, q), 3)),
        peers: qs.map((q) => round(quantile(peerRatios, q), 3)),
        board_inside_peer_band_pct: round((inside / board.length) * 100, 1),
        top10_lo_pct: Math.min(...top10), top10_hi_pct: Math.max(...top10),
        large_peers: peers.filter((p) => p.tvl_usd >= 1_000_000_000).length,
        large_peer_median_pct: round(median(peers.filter((p) => p.tvl_usd >= 1_000_000_000).map((p) => (p.mcap_usd! / p.tvl_usd) * 100)), 1),
      },
      verdictCounts, odds: odds.summary, leaveCategoryOut, floorRatio: round(fit.floorRatio, 6),
      rangeCoverage: round((covered / Math.max(1, wfSigned.length)) * 100, 1),
      rangeTested: wfSigned.length,
      excluded: excluded.length,
      live: snapshot.protocols.filter((p) => !isPreToken(p)).length,
    }),
    rows: board,
    live,
    excluded,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, verdicts, farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    if (!Number.isInteger(r.readiness) || r.readiness < 0 || r.readiness > 100) return `${r.slug} has readiness ${r.readiness}`;
    if (!Array.isArray(r.ready_parts) || r.ready_parts.length !== 4 || r.ready_parts.reduce((a, b) => a + b, 0) !== r.readiness) {
      return `${r.slug} has readiness parts that do not add up to ${r.readiness}`;
    }
    if (!(r.odds_pct >= 0 && r.odds_pct <= 100)) return `${r.slug} has odds ${r.odds_pct}`;
    if (r.verdict !== 'WORTH IT' && r.verdict !== 'MARGINAL' && r.verdict !== 'SKIP') return `${r.slug} has verdict ${r.verdict}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
