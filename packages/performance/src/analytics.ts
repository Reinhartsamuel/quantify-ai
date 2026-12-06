/**
 * Pure, deterministic backtest analytics.
 *
 * Every function here derives its result from the engine output (per-trade
 * returns and the candle-level equity curve). Nothing re-fetches market data,
 * and no function is allowed to leak NaN/Infinity: when a metric is undefined
 * (empty input, too few observations, zero variance) the function returns
 * `null` instead of a poisoned number.
 */

// ------------------------------------------------------------------ helpers

export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  let total = 0;
  for (const value of values) total += value;
  return total / values.length;
}

/** Sample standard deviation (divides by n-1). Null when fewer than 2 points. */
export function sampleStd(values: readonly number[]): number | null {
  if (values.length < 2) return null;
  const mu = mean(values) as number;
  let sumSquares = 0;
  for (const value of values) sumSquares += (value - mu) ** 2;
  return Math.sqrt(sumSquares / (values.length - 1));
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] as number;
  return ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

/**
 * Percentile of an already-sorted ascending series using linear interpolation
 * between closest ranks (the same method as numpy's default `linear`).
 */
export function percentile(sorted: readonly number[], p: number): number | null {
  const n = sorted.length;
  if (n === 0) return null;
  if (n === 1) return sorted[0] as number;
  const rank = (p / 100) * (n - 1);
  const lower = Math.floor(rank);
  const upper = Math.ceil(rank);
  if (lower === upper) return sorted[lower] as number;
  const weight = rank - lower;
  return (
    (sorted[lower] as number) + ((sorted[upper] as number) - (sorted[lower] as number)) * weight
  );
}

/**
 * Sample skewness g1 (Fisher–Pearson, bias-corrected):
 *   g1 = n / ((n-1)(n-2)) * Σ ((x - μ) / s)^3
 * Requires at least 3 observations; returns null otherwise.
 */
export function skewness(values: readonly number[]): number | null {
  const n = values.length;
  if (n < 3) return null;
  const std = sampleStd(values);
  if (std === null || std === 0) return null;
  const mu = mean(values) as number;
  let sum = 0;
  for (const value of values) sum += ((value - mu) / std) ** 3;
  return (n / ((n - 1) * (n - 2))) * sum;
}

/**
 * Sample excess kurtosis (Fisher, bias-corrected):
 *   g2 = n(n+1)/((n-1)(n-2)(n-3)) * Σ ((x - μ) / s)^4 - 3(n-1)^2/((n-2)(n-3))
 * Requires at least 4 observations; returns null otherwise.
 */
export function excessKurtosis(values: readonly number[]): number | null {
  const n = values.length;
  if (n < 4) return null;
  const std = sampleStd(values);
  if (std === null || std === 0) return null;
  const mu = mean(values) as number;
  let sum = 0;
  for (const value of values) sum += ((value - mu) / std) ** 4;
  const first = (n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3));
  const second = (3 * (n - 1) ** 2) / ((n - 2) * (n - 3));
  return first * sum - second;
}

// -------------------------------------------------------------- distribution

export type HistogramBin = { from: number; to: number; count: number };

/** Equal-width histogram spanning [min, max] of the series. */
export function histogram(values: readonly number[], binCount = 20): HistogramBin[] {
  if (values.length === 0) return [];
  const bins = Math.max(1, Math.floor(binCount));
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const width = max > min ? (max - min) / bins : 1;
  const result: HistogramBin[] = [];
  for (let index = 0; index < bins; index += 1) {
    result.push({ from: min + index * width, to: min + (index + 1) * width, count: 0 });
  }
  for (const value of values) {
    let slot = Math.floor((value - min) / width);
    if (slot < 0) slot = 0;
    if (slot >= bins) slot = bins - 1;
    (result[slot] as HistogramBin).count += 1;
  }
  return result;
}

export type DistributionStats = {
  count: number;
  mean: number | null;
  median: number | null;
  std: number | null;
  min: number | null;
  max: number | null;
  skew: number | null;
  kurtosis: number | null;
};

export type ReturnsDistribution = {
  stats: DistributionStats;
  /** 5th / 95th percentile of the per-trade returns. */
  p5: number | null;
  p95: number | null;
  /** Convenience mirror of stats.mean for the histogram mean marker. */
  mean: number | null;
  histogram: HistogramBin[];
};

// ------------------------------------------------------- trade-based equity

export type AnalyticsTrade = {
  exitTime: string;
  returnPct: number;
  netPnl: number;
  /** Entry notional (entry price * quantity); used to scale transaction costs. */
  notional?: number;
};

export type EquityCurvePointLike = { timestamp: number; equity: number };

export type TradeEquityPoint = {
  tradeNumber: number;
  equity: number;
  peak: number;
  drawdownPct: number;
};

/**
 * Equity curve sampled at each trade exit, indexed by trade number (0..N)
 * rather than wall-clock, so the x-axis is "trades completed". The origin point
 * (tradeNumber 0) is the initial capital. Peak and drawdown are the running
 * maximum and the percentage below it.
 */
export function tradeBasedEquity(
  trades: readonly AnalyticsTrade[],
  equityCurve: readonly EquityCurvePointLike[],
  initialCapital: number,
): TradeEquityPoint[] {
  const sortedCurve = [...equityCurve].sort((left, right) => left.timestamp - right.timestamp);
  const points: TradeEquityPoint[] = [
    { tradeNumber: 0, equity: initialCapital, peak: initialCapital, drawdownPct: 0 },
  ];
  let peak = initialCapital;
  let cursor = 0;
  for (let index = 0; index < trades.length; index += 1) {
    const exitMs = Date.parse((trades[index] as AnalyticsTrade).exitTime);
    let equity = initialCapital;
    while (
      cursor < sortedCurve.length &&
      (sortedCurve[cursor] as EquityCurvePointLike).timestamp <= exitMs
    ) {
      equity = (sortedCurve[cursor] as EquityCurvePointLike).equity;
      cursor += 1;
    }
    // A trade can exit at the same candle as the previous one; rewind one step
    // so the equity reflects the point at or before this exit.
    if (cursor > 0 && cursor <= sortedCurve.length) {
      const candidate = sortedCurve[cursor - 1] as EquityCurvePointLike | undefined;
      if (candidate && candidate.timestamp <= exitMs) equity = candidate.equity;
    }
    if (equity > peak) peak = equity;
    const drawdownPct = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
    points.push({ tradeNumber: index + 1, equity, peak, drawdownPct });
  }
  return points;
}

/** Largest peak-to-trough decline of a raw equity series, as a percentage (0..100). */
export function maxDrawdownPctFromSeries(series: readonly number[]): number {
  let peak = Number.NEGATIVE_INFINITY;
  let maximum = 0;
  for (const equity of series) {
    if (equity > peak) peak = equity;
    if (peak > 0) {
      const drawdown = ((peak - equity) / peak) * 100;
      if (drawdown > maximum) maximum = drawdown;
    }
  }
  return maximum;
}

export function returnsDistribution(
  returns: readonly number[],
  binCount = 20,
): ReturnsDistribution {
  const sorted = [...returns].sort((left, right) => left - right);
  const stats: DistributionStats = {
    count: returns.length,
    mean: mean(returns),
    median: median(returns),
    std: sampleStd(returns),
    min: returns.length === 0 ? null : (sorted[0] as number),
    max: returns.length === 0 ? null : (sorted[sorted.length - 1] as number),
    skew: skewness(returns),
    kurtosis: excessKurtosis(returns),
  };
  return {
    stats,
    p5: percentile(sorted, 5),
    p95: percentile(sorted, 95),
    mean: stats.mean,
    histogram: histogram(returns, binCount),
  };
}

// -------------------------------------------------------------- Sharpe ratio

/**
 * Per-trade Sharpe ratio, annualized by `sqrt(periodsPerYear)`.
 *
 * `periodsPerYear` is the number of trades expected in a year (see
 * `annualizationFactor`). Using a per-trade Sharpe with sqrt(periodsPerYear)
 * keeps the same "return / risk * sqrt(frequency)" shape as the textbook
 * Sharpe; the engine derives `periodsPerYear` from the observed trade
 * frequency so the scaling is explicit and reproducible.
 *
 * Returns null when there are fewer than two trades or the sample variance is
 * zero (undefined Sharpe rather than Infinity).
 */
export function sharpeRatio(returns: readonly number[], periodsPerYear: number): number | null {
  if (returns.length < 2) return null;
  const std = sampleStd(returns);
  const mu = mean(returns);
  if (std === null || std === 0 || mu === null) return null;
  const scale = periodsPerYear > 0 ? Math.sqrt(periodsPerYear) : 1;
  return (mu / std) * scale;
}

export type RollingSharpePoint = { tradeNumber: number; sharpe: number | null };

/**
 * Rolling Sharpe over a trailing window of trades. One point per trade from
 * `window` onward (tradeNumber = index of the last trade in the window, 1-based).
 * A window with zero variance yields a null Sharpe so the series never carries
 * Infinity.
 */
export function rollingSharpe(
  returns: readonly number[],
  window: number,
  periodsPerYear: number,
): RollingSharpePoint[] {
  if (window < 2 || returns.length < window) return [];
  const points: RollingSharpePoint[] = [];
  for (let end = window; end <= returns.length; end += 1) {
    const slice = returns.slice(end - window, end);
    points.push({ tradeNumber: end, sharpe: sharpeRatio(slice, periodsPerYear) });
  }
  return points;
}

// ------------------------------------------------------------- Monte Carlo

/** Deterministic 32-bit PRNG (mulberry32). Same seed -> same stream. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export type MonteCarloSuccessRates = {
  positiveReturn: number;
  positiveSharpe: number;
  survivable: number;
  overall: number;
};

export type MonteCarloOptions = {
  simulations?: number;
  seed?: number;
  periodsPerYear?: number;
};

export type MonteCarloResult = {
  simulations: number;
  seed: number;
  tradeCount: number;
  successRates: MonteCarloSuccessRates;
};

export const MONTE_CARLO_DEFAULT_SEED = 20260101;
export const MONTE_CARLO_DEFAULT_SIMULATIONS = 1_000;
export const MONTE_CARLO_SURVIVAL_DRAWDOWN_PCT = 50;

/**
 * Bootstrap Monte Carlo over the per-trade return sequence.
 *
 * Each of `simulations` runs resamples the trade returns WITH replacement
 * (same length as the original sequence), compounds the equity path from the
 * initial capital, and scores the outcome. Determinism is required so the
 * engine's `outputHash` is stable, so the resampling uses a fixed-seed
 * mulberry32 PRNG (default seed 20260101).
 *
 * Success rates are the fraction of simulations that satisfy:
 *  - positiveReturn: ending equity > initial capital
 *  - positiveSharpe: annualized Sharpe of the resampled returns > 0
 *  - survivable:     max drawdown of the resampled equity path < 50%
 *  - overall:        all three above
 */
export function monteCarlo(
  returns: readonly number[],
  initialCapital: number,
  options: MonteCarloOptions = {},
): MonteCarloResult {
  const simulations = Math.max(
    1,
    Math.floor(options.simulations ?? MONTE_CARLO_DEFAULT_SIMULATIONS),
  );
  const seed = options.seed ?? MONTE_CARLO_DEFAULT_SEED;
  const periodsPerYear = options.periodsPerYear ?? 1;
  const empty: MonteCarloSuccessRates = {
    positiveReturn: 0,
    positiveSharpe: 0,
    survivable: 0,
    overall: 0,
  };
  if (returns.length === 0) {
    return { simulations, seed, tradeCount: 0, successRates: empty };
  }
  const random = mulberry32(seed);
  let positiveReturn = 0;
  let positiveSharpe = 0;
  let survivable = 0;
  let overall = 0;
  const sample: number[] = new Array(returns.length);
  for (let run = 0; run < simulations; run += 1) {
    let equity = initialCapital;
    const path: number[] = [equity];
    for (let index = 0; index < returns.length; index += 1) {
      const picked = returns[Math.floor(random() * returns.length)] as number;
      sample[index] = picked;
      equity *= 1 + picked;
      path.push(equity);
    }
    const totalReturn = initialCapital > 0 ? equity / initialCapital - 1 : 0;
    const sharpe = sharpeRatio(sample, periodsPerYear);
    const drawdown = maxDrawdownPctFromSeries(path);
    const okReturn = totalReturn > 0;
    const okSharpe = sharpe !== null && sharpe > 0;
    const okSurvive = drawdown < MONTE_CARLO_SURVIVAL_DRAWDOWN_PCT;
    if (okReturn) positiveReturn += 1;
    if (okSharpe) positiveSharpe += 1;
    if (okSurvive) survivable += 1;
    if (okReturn && okSharpe && okSurvive) overall += 1;
  }
  return {
    simulations,
    seed,
    tradeCount: returns.length,
    successRates: {
      positiveReturn: positiveReturn / simulations,
      positiveSharpe: positiveSharpe / simulations,
      survivable: survivable / simulations,
      overall: overall / simulations,
    },
  };
}

// -------------------------------------------------------- transaction costs

export type CostImpactInput = {
  initialCapital: number;
  endingEquity: number;
  /** Sum of entry notional across all round trips (used to scale the cost). */
  totalNotional: number;
};

export type CostImpactOptions = { maxBps?: number; steps?: number };

export type CostImpact = {
  initialCapital: number;
  endingEquity: number;
  totalNotional: number;
  sweepBps: number[];
  sweepEquity: number[];
  breakevenBps: number | null;
  warning: string | null;
};

/**
 * Ending equity as a function of an ADDITIONAL round-trip transaction cost.
 *
 * Model: an extra cost of `c` bps is charged on both the entry and the exit of
 * every round trip, i.e. `2 * c/10_000 * notional` per trade. Summed over the
 * sequence that is linear in `c`:
 *   endingEquity(c) = endingEquity(0) - 2 * totalNotional * c / 10_000
 * (The baseline `endingEquity` already includes the configured fee + slippage.)
 *
 * Breakeven is the cost at which ending equity equals the initial capital:
 *   breakeven = (endingEquity - initialCapital) / (2 * totalNotional) * 10_000
 * If the strategy is already unprofitable, or nothing was traded, breakeven is
 * undefined (null) and a warning explains why.
 */
export function costImpact(input: CostImpactInput, options: CostImpactOptions = {}): CostImpact {
  const { initialCapital, endingEquity, totalNotional } = input;
  let breakevenBps: number | null = null;
  let warning: string | null = null;
  if (!(totalNotional > 0)) {
    warning = "No traded notional, so a cost breakeven cannot be computed.";
  } else if (endingEquity <= initialCapital) {
    warning =
      "Ending equity is at or below the initial capital before extra costs, so the strategy never returns to breakeven.";
    breakevenBps = null;
  } else {
    breakevenBps = ((endingEquity - initialCapital) / (2 * totalNotional)) * 10_000;
  }
  const steps = Math.max(2, Math.floor(options.steps ?? 21));
  const defaultMax = options.maxBps ?? 200;
  const maxBps =
    breakevenBps !== null ? Math.max(defaultMax, Math.ceil(breakevenBps * 1.5)) : defaultMax;
  const sweepBps: number[] = [];
  const sweepEquity: number[] = [];
  for (let index = 0; index < steps; index += 1) {
    const bps = (maxBps * index) / (steps - 1);
    sweepBps.push(Math.round(bps * 100) / 100);
    sweepEquity.push(endingEquity - 2 * totalNotional * (bps / 10_000));
  }
  return {
    initialCapital,
    endingEquity,
    totalNotional,
    sweepBps,
    sweepEquity,
    breakevenBps,
    warning,
  };
}

// -------------------------------------------------------- statistical tests

/** Regularized incomplete beta I_x(a, b) via the Lentz continued fraction. */
function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const lnBeta = logGamma(a + b) - logGamma(a) - logGamma(b);
  const front = Math.exp(lnBeta + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) {
    return (front * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIterations = 200;
  const epsilon = 3e-12;
  const tiny = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxIterations; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < epsilon) break;
  }
  return h;
}

/** Lanczos approximation of log Γ(z) for z > 0. */
function logGamma(z: number): number {
  const coefficients = [
    76.18009172947146, -86.50532032941678, 24.01409824083091, -1.231739572450155,
    0.1208650973866179e-2, -0.5395239384953e-5,
  ];
  const x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j += 1) {
    y += 1;
    ser += (coefficients[j] as number) / y;
  }
  return -tmp + Math.log((2.5066282746310007 * ser) / x);
}

/** Two-sided p-value for the Student-t distribution with `df` degrees of freedom. */
export function studentTTwoSidedP(t: number, df: number): number {
  if (!(df > 0)) return 1;
  const x = df / (df + t * t);
  return regularizedIncompleteBeta(df / 2, 0.5, x);
}

export type SignificanceResult = {
  tStatistic: number | null;
  pValue: number | null;
  /** 0..1 score = 1 - p, so a p of 0.05 scores 0.95. */
  score: number | null;
};

/**
 * One-sample t-test that the mean per-trade return differs from zero.
 * Score maps the two-sided p-value to 0..1 via `1 - p`.
 * Needs at least 3 trades; returns nulls otherwise.
 */
export function significanceScore(returns: readonly number[]): SignificanceResult {
  const n = returns.length;
  if (n < 3) return { tStatistic: null, pValue: null, score: null };
  const std = sampleStd(returns);
  const mu = mean(returns);
  if (std === null || mu === null || std === 0) {
    return { tStatistic: null, pValue: null, score: null };
  }
  const tStatistic = mu / (std / Math.sqrt(n));
  const pValue = studentTTwoSidedP(tStatistic, n - 1);
  return { tStatistic, pValue, score: clamp01(1 - pValue) };
}

/** Sample adequacy: min(1, n / 30). 30+ trades score 1.0. */
export function sampleAdequacyScore(tradeCount: number): number {
  if (!(tradeCount > 0)) return 0;
  return clamp01(tradeCount / 30);
}

export type NormalityResult = {
  jarqueBera: number | null;
  pValue: number | null;
  /** 0..1 score = the χ²(2) p-value (higher = more normal-looking). */
  score: number | null;
};

/**
 * Jarque–Bera normality test on the per-trade returns.
 * JB = n/6 * (S² + K²/4) where S is sample skewness and K excess kurtosis.
 * Under the normal null JB ~ χ²(2), so p = exp(-JB/2). Needs at least 4 trades.
 */
export function normalityScore(returns: readonly number[]): NormalityResult {
  const n = returns.length;
  const s = skewness(returns);
  const k = excessKurtosis(returns);
  if (n < 4 || s === null || k === null) {
    return { jarqueBera: null, pValue: null, score: null };
  }
  const jarqueBera = (n / 6) * (s * s + (k * k) / 4);
  const pValue = Math.exp(-jarqueBera / 2);
  return { jarqueBera, pValue, score: clamp01(pValue) };
}

export type ValidityTests = {
  significance: number | null;
  sampleAdequacy: number;
  normality: number | null;
  tStatistic: number | null;
  pValue: number | null;
  jarqueBera: number | null;
  tradeCount: number;
};

export function validityTests(returns: readonly number[]): ValidityTests {
  const significance = significanceScore(returns);
  const normality = normalityScore(returns);
  return {
    significance: significance.score,
    sampleAdequacy: sampleAdequacyScore(returns.length),
    normality: normality.score,
    tStatistic: significance.tStatistic,
    pValue: significance.pValue,
    jarqueBera: normality.jarqueBera,
    tradeCount: returns.length,
  };
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

// ------------------------------------------------- monthly risk-return profile

export type MonthlyRiskReturnPoint = {
  month: string;
  returnPct: number;
  volatilityPct: number | null;
  sharpe: number | null;
};

/**
 * Aggregate the (candle-level) equity curve into calendar months (UTC) and
 * expose a scatter point per month: x = within-month volatility, y = monthly
 * return, colour = the per-month Sharpe (monthly return / monthly volatility).
 *
 * - startEquity = the previous month's last equity (or the initial capital for
 *   the first month); endEquity = the month's last equity.
 * - monthly return = endEquity / startEquity - 1.
 * - within-month volatility = sample standard deviation of the candle-to-candle
 *   equity returns inside the month (the first uses startEquity), NOT annualized.
 * - Sharpe = monthly return / volatility, null when volatility is 0 or undefined.
 */
export function monthlyRiskReturn(
  equityCurve: readonly EquityCurvePointLike[],
  initialCapital: number,
): MonthlyRiskReturnPoint[] {
  if (equityCurve.length === 0) return [];
  const sorted = [...equityCurve].sort((left, right) => left.timestamp - right.timestamp);
  const groups: Array<{ month: string; equities: number[] }> = [];
  for (const point of sorted) {
    const date = new Date(point.timestamp);
    const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    const last = groups.at(-1);
    if (last && last.month === month) last.equities.push(point.equity);
    else groups.push({ month, equities: [point.equity] });
  }
  const points: MonthlyRiskReturnPoint[] = [];
  let previousEnd = initialCapital;
  for (const group of groups) {
    const start = previousEnd;
    const end = group.equities.at(-1) as number;
    const within: number[] = [];
    let running = start;
    for (const equity of group.equities) {
      within.push(running > 0 ? equity / running - 1 : 0);
      running = equity;
    }
    const volFraction = sampleStd(within);
    const returnPct = start > 0 ? (end / start - 1) * 100 : 0;
    const volatilityPct = volFraction === null ? null : volFraction * 100;
    const sharpe = volatilityPct !== null && volatilityPct > 0 ? returnPct / volatilityPct : null;
    points.push({ month: group.month, returnPct, volatilityPct, sharpe });
    previousEnd = end;
  }
  return points;
}

// ---------------------------------------------------------------- orchestrator

export const ANALYTICS_VERSION = "1.0.0";
export const DEFAULT_ROLLING_WINDOW = 12;
export const DEFAULT_HISTOGRAM_BINS = 20;
const MS_PER_YEAR = 365.25 * 24 * 3600 * 1000;

export type RollingSharpe = {
  window: number;
  periodsPerYear: number;
  reference: number;
  points: RollingSharpePoint[];
};

export type BacktestAnalytics = {
  version: string;
  tradeCount: number;
  periodsPerYear: number;
  equityCurve: TradeEquityPoint[];
  returns: ReturnsDistribution;
  rollingSharpe: RollingSharpe;
  monteCarlo: MonteCarloResult;
  costImpact: CostImpact;
  validity: ValidityTests;
  riskReturn: MonthlyRiskReturnPoint[];
  warnings: string[];
};

export type ComputeAnalyticsInput = {
  initialCapital: number;
  endingEquity: number;
  trades: readonly AnalyticsTrade[];
  equityCurve: readonly EquityCurvePointLike[];
};

export type ComputeAnalyticsOptions = {
  rollingWindow?: number;
  monteCarloSimulations?: number;
  monteCarloSeed?: number;
  histogramBins?: number;
};

/**
 * Trades-per-year scaling used to annualize the Sharpe ratio. Derived from the
 * observed trade frequency: tradeCount / spanYears, where the span is the
 * wall-clock width of the equity curve. Clamped to [1, 8760]; falls back to 252
 * (daily convention) when the span is missing or degenerate. Recorded on the
 * analytics payload so the scaling is explicit and reproducible.
 */
export function annualizationFactor(
  equityCurve: readonly EquityCurvePointLike[],
  tradeCount: number,
): number {
  if (tradeCount < 1 || equityCurve.length < 2) return 252;
  const sorted = [...equityCurve].sort((left, right) => left.timestamp - right.timestamp);
  const spanMs =
    (sorted.at(-1) as EquityCurvePointLike).timestamp -
    (sorted[0] as EquityCurvePointLike).timestamp;
  if (!(spanMs > 0)) return 252;
  const years = spanMs / MS_PER_YEAR;
  const perYear = tradeCount / years;
  if (!Number.isFinite(perYear)) return 252;
  return Math.min(8_760, Math.max(1, perYear));
}

export function computeAnalytics(
  input: ComputeAnalyticsInput,
  options: ComputeAnalyticsOptions = {},
): BacktestAnalytics {
  const { initialCapital, endingEquity, trades, equityCurve } = input;
  const rollingWindow = options.rollingWindow ?? DEFAULT_ROLLING_WINDOW;
  const histogramBins = options.histogramBins ?? DEFAULT_HISTOGRAM_BINS;
  const returns = trades.map((trade) => trade.returnPct / 100);
  const periodsPerYear = annualizationFactor(equityCurve, trades.length);
  const distribution = returnsDistribution(returns, histogramBins);
  const rolling = rollingSharpe(returns, rollingWindow, periodsPerYear);
  const monteCarloResult = monteCarlo(returns, initialCapital, {
    simulations: options.monteCarloSimulations ?? MONTE_CARLO_DEFAULT_SIMULATIONS,
    seed: options.monteCarloSeed ?? MONTE_CARLO_DEFAULT_SEED,
    periodsPerYear,
  });
  const totalNotional = trades.reduce((sum, trade) => sum + (trade.notional ?? 0), 0);
  const costs = costImpact({ initialCapital, endingEquity, totalNotional });
  const validity = validityTests(returns);
  const riskReturn = monthlyRiskReturn(equityCurve, initialCapital);

  const warnings: string[] = [];
  if (trades.length === 0) {
    warnings.push("No closed trades in this run, so trade-level analytics are empty.");
  } else if (trades.length < rollingWindow) {
    warnings.push(
      `Rolling Sharpe needs at least ${rollingWindow} trades; this run closed ${trades.length}.`,
    );
  }
  if (costs.warning) warnings.push(costs.warning);

  return {
    version: ANALYTICS_VERSION,
    tradeCount: trades.length,
    periodsPerYear,
    equityCurve: tradeBasedEquity(trades, equityCurve, initialCapital),
    returns: distribution,
    rollingSharpe: {
      window: rollingWindow,
      periodsPerYear,
      reference: 1,
      points: rolling,
    },
    monteCarlo: monteCarloResult,
    costImpact: costs,
    validity,
    riskReturn,
    warnings,
  };
}
