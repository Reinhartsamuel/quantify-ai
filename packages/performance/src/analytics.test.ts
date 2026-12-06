import { describe, expect, it } from "vitest";
import {
  ANALYTICS_VERSION,
  annualizationFactor,
  computeAnalytics,
  costImpact,
  excessKurtosis,
  histogram,
  MONTE_CARLO_DEFAULT_SEED,
  maxDrawdownPctFromSeries,
  mean,
  median,
  monteCarlo,
  monthlyRiskReturn,
  mulberry32,
  normalityScore,
  percentile,
  returnsDistribution,
  rollingSharpe,
  sampleAdequacyScore,
  sampleStd,
  sharpeRatio,
  significanceScore,
  skewness,
  studentTTwoSidedP,
  tradeBasedEquity,
  validityTests,
} from "./analytics.js";

const SERIES = [0.01, -0.02, 0.03, 0.005];

describe("descriptive statistics", () => {
  it("returns null for an empty series instead of NaN", () => {
    expect(mean([])).toBeNull();
    expect(sampleStd([])).toBeNull();
    expect(median([])).toBeNull();
    expect(skewness([])).toBeNull();
    expect(excessKurtosis([])).toBeNull();
  });

  it("computes mean and median", () => {
    expect(mean(SERIES)).toBeCloseTo(0.00625, 12);
    expect(median(SERIES)).toBeCloseTo(0.0075, 12);
    // median of an even-length sorted series is the average of the middle two
    expect(median([3, 1, 4, 2])).toBeCloseTo(2.5, 12);
    expect(median([5, 1, 3])).toBeCloseTo(3, 12);
  });

  it("computes the sample standard deviation (n-1)", () => {
    expect(sampleStd(SERIES)).toBeCloseTo(0.02056493779875511, 12);
    expect(sampleStd([2])).toBeNull();
  });

  it("computes sample skewness and excess kurtosis", () => {
    expect(skewness(SERIES)).toBeCloseTo(-0.35571568499484696, 10);
    expect(excessKurtosis(SERIES)).toBeCloseTo(1.282147103788013, 10);
    // not enough observations for the moments
    expect(skewness([1, 2])).toBeNull();
    expect(excessKurtosis([1, 2, 3])).toBeNull();
  });

  it("interpolates percentiles like numpy's linear method", () => {
    const sorted = [...SERIES].sort((a, b) => a - b);
    expect(percentile(sorted, 5)).toBeCloseTo(-0.01625, 12);
    expect(percentile(sorted, 95)).toBeCloseTo(0.027, 12);
    expect(percentile(sorted, 50)).toBeCloseTo(median(sorted) as number, 12);
    expect(percentile([], 50)).toBeNull();
  });
});

describe("histogram", () => {
  it("bins values into equal-width buckets that span the data", () => {
    const bins = histogram([0, 1, 2, 3, 4], 5);
    expect(bins).toHaveLength(5);
    expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(5);
    expect(bins[0]?.from).toBeCloseTo(0, 12);
    expect(bins.at(-1)?.to).toBeCloseTo(4, 12);
  });

  it("returns an empty array for an empty series", () => {
    expect(histogram([], 5)).toEqual([]);
  });
});

describe("returnsDistribution", () => {
  it("summarises the per-trade return distribution", () => {
    const dist = returnsDistribution(SERIES, 4);
    expect(dist.stats.count).toBe(4);
    expect(dist.stats.mean).toBeCloseTo(0.00625, 12);
    expect(dist.stats.median).toBeCloseTo(0.0075, 12);
    expect(dist.stats.std).toBeCloseTo(0.02056493779875511, 12);
    expect(dist.stats.min).toBeCloseTo(-0.02, 12);
    expect(dist.stats.max).toBeCloseTo(0.03, 12);
    expect(dist.stats.skew).toBeCloseTo(-0.35571568499484696, 10);
    expect(dist.stats.kurtosis).toBeCloseTo(1.282147103788013, 10);
    expect(dist.p5).toBeCloseTo(-0.01625, 12);
    expect(dist.p95).toBeCloseTo(0.027, 12);
    expect(dist.mean).toBeCloseTo(0.00625, 12);
    expect(dist.histogram.reduce((sum, bin) => sum + bin.count, 0)).toBe(4);
  });

  it("returns honest nulls for an empty series", () => {
    const dist = returnsDistribution([]);
    expect(dist.stats.count).toBe(0);
    expect(dist.stats.mean).toBeNull();
    expect(dist.mean).toBeNull();
    expect(dist.p5).toBeNull();
    expect(dist.histogram).toEqual([]);
  });

  it("never produces NaN for a single trade", () => {
    const dist = returnsDistribution([0.0123]);
    expect(dist.stats.mean).toBeCloseTo(0.0123, 12);
    expect(dist.stats.std).toBeNull();
    expect(dist.stats.skew).toBeNull();
    expect(Number.isNaN(dist.stats.mean ?? 0)).toBe(false);
  });
});

const equityPoint = (timestamp: string, equity: number) => ({
  timestamp: Date.parse(timestamp),
  equity,
});
const tradeAt = (exitTime: string) => ({ exitTime, returnPct: 0, netPnl: 0 });

describe("tradeBasedEquity", () => {
  const curve = [
    equityPoint("2025-01-01T00:00:00.000Z", 100),
    equityPoint("2025-01-01T01:00:00.000Z", 110),
    equityPoint("2025-01-01T02:00:00.000Z", 105),
    equityPoint("2025-01-01T03:00:00.000Z", 120),
  ];

  it("plots equity at each trade exit against trade number, with peak and drawdown", () => {
    const points = tradeBasedEquity(
      [
        tradeAt("2025-01-01T01:00:00.000Z"),
        tradeAt("2025-01-01T02:00:00.000Z"),
        tradeAt("2025-01-01T03:00:00.000Z"),
      ],
      curve,
      100,
    );
    expect(points).toHaveLength(4);
    expect(points[0]).toEqual({ tradeNumber: 0, equity: 100, peak: 100, drawdownPct: 0 });
    expect(points[1]).toEqual({ tradeNumber: 1, equity: 110, peak: 110, drawdownPct: 0 });
    expect(points[2]?.equity).toBe(105);
    expect(points[2]?.peak).toBe(110);
    expect(points[2]?.drawdownPct).toBeCloseTo(4.545454545454546, 10);
    expect(points[3]?.equity).toBe(120);
    expect(points[3]?.peak).toBe(120);
    expect(points[3]?.drawdownPct).toBe(0);
  });

  it("falls back to the initial capital before any equity point is known", () => {
    const points = tradeBasedEquity([tradeAt("2024-12-31T00:00:00.000Z")], curve, 100);
    expect(points[1]).toEqual({ tradeNumber: 1, equity: 100, peak: 100, drawdownPct: 0 });
  });

  it("returns only the origin point when there are no trades", () => {
    expect(tradeBasedEquity([], curve, 100)).toEqual([
      { tradeNumber: 0, equity: 100, peak: 100, drawdownPct: 0 },
    ]);
  });
});

describe("maxDrawdownPctFromSeries", () => {
  it("finds the largest peak-to-trough decline as a percentage", () => {
    expect(maxDrawdownPctFromSeries([100, 110, 105, 120])).toBeCloseTo(4.545454545454546, 10);
    expect(maxDrawdownPctFromSeries([100, 50, 60, 40])).toBeCloseTo(60, 10);
  });

  it("returns 0 for a monotonically rising or flat series", () => {
    expect(maxDrawdownPctFromSeries([100, 120, 130])).toBe(0);
    expect(maxDrawdownPctFromSeries([100, 100, 100])).toBe(0);
    expect(maxDrawdownPctFromSeries([])).toBe(0);
  });
});

describe("sharpeRatio", () => {
  it("annualizes the per-trade Sharpe by sqrt(periodsPerYear)", () => {
    expect(sharpeRatio([0.01, 0.03], 1)).toBeCloseTo(Math.SQRT2, 12);
    expect(sharpeRatio([0.01, 0.03], 252)).toBeCloseTo(22.449944320643652, 10);
  });

  it("returns null for undefined Sharpe (too few points or zero variance)", () => {
    expect(sharpeRatio([0.01], 1)).toBeNull();
    expect(sharpeRatio([0.05, 0.05], 1)).toBeNull();
    expect(sharpeRatio([], 1)).toBeNull();
  });
});

describe("rollingSharpe", () => {
  it("computes the trailing-window Sharpe at each trade boundary", () => {
    const points = rollingSharpe([0.01, -0.01, 0.02, -0.02], 2, 1);
    expect(points).toEqual([
      { tradeNumber: 2, sharpe: 0 },
      { tradeNumber: 3, sharpe: 0.23570226039551584 },
      { tradeNumber: 4, sharpe: 0 },
    ]);
  });

  it("marks a window with zero variance as null instead of Infinity", () => {
    const points = rollingSharpe([0.05, 0.05, 0.05], 2, 1);
    expect(points).toEqual([
      { tradeNumber: 2, sharpe: null },
      { tradeNumber: 3, sharpe: null },
    ]);
  });

  it("returns no points when there are fewer trades than the window", () => {
    expect(rollingSharpe([0.01, 0.02], 12, 1)).toEqual([]);
  });
});

describe("mulberry32", () => {
  it("is a deterministic PRNG in [0, 1)", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    const first = [a(), a(), a()];
    const second = [b(), b(), b()];
    expect(first).toEqual(second);
    for (const value of first) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("monteCarlo", () => {
  it("reports success for an all-winning sequence (Sharpe undefined on zero-variance resamples)", () => {
    const result = monteCarlo([0.01, 0.02, 0.03], 1_000, {
      simulations: 100,
      seed: 7,
      periodsPerYear: 1,
    });
    expect(result.tradeCount).toBe(3);
    // Any resample of strictly positive returns ends above the initial capital
    // and never draws down, so these two are certain.
    expect(result.successRates.positiveReturn).toBe(1);
    expect(result.successRates.survivable).toBe(1);
    // A resample that happens to draw the same value every time has zero
    // variance, so its Sharpe is undefined (null) rather than positive.
    expect(result.successRates.positiveSharpe).toBeGreaterThanOrEqual(0.9);
    expect(result.successRates.overall).toBeGreaterThanOrEqual(0.9);
  });

  it("reports 0% success for an all-losing sequence that breaches 50% drawdown", () => {
    const result = monteCarlo([-0.5, -0.5, -0.5], 1_000, {
      simulations: 100,
      seed: 7,
      periodsPerYear: 1,
    });
    expect(result.successRates.positiveReturn).toBe(0);
    expect(result.successRates.positiveSharpe).toBe(0);
    expect(result.successRates.survivable).toBe(0);
    expect(result.successRates.overall).toBe(0);
  });

  it("is deterministic for a fixed seed and reports a bounded rate", () => {
    const options = { simulations: 250, seed: 99, periodsPerYear: 12 };
    const first = monteCarlo([0.02, -0.01, 0.03, -0.02, 0.01], 1_000, options);
    const second = monteCarlo([0.02, -0.01, 0.03, -0.02, 0.01], 1_000, options);
    expect(first).toEqual(second);
    for (const rate of Object.values(first.successRates)) {
      expect(rate).toBeGreaterThanOrEqual(0);
      expect(rate).toBeLessThanOrEqual(1);
    }
  });

  it("returns zeroed rates and a trade count of 0 for an empty sequence", () => {
    const result = monteCarlo([], 1_000, { simulations: 10, seed: 1, periodsPerYear: 1 });
    expect(result.tradeCount).toBe(0);
    expect(result.successRates).toEqual({
      positiveReturn: 0,
      positiveSharpe: 0,
      survivable: 0,
      overall: 0,
    });
  });
});

describe("costImpact", () => {
  it("computes the breakeven cost in bps where ending equity returns to the initial capital", () => {
    const impact = costImpact(
      { initialCapital: 1_000, endingEquity: 1_200, totalNotional: 10_000 },
      { maxBps: 200, steps: 21 },
    );
    expect(impact.breakevenBps).toBeCloseTo(100, 10);
    expect(impact.sweepBps).toHaveLength(21);
    expect(impact.sweepBps[0]).toBe(0);
    expect(impact.sweepBps.at(-1)).toBe(200);
    expect(impact.sweepEquity[0]).toBeCloseTo(1_200, 10);
    // at 100 bps the extra cost (2 * 10_000 * 0.01) exactly cancels the profit
    const at100 = impact.sweepEquity[impact.sweepBps.indexOf(100)];
    expect(at100).toBeCloseTo(1_000, 10);
  });

  it("reports null and a warning when the strategy never breaks even", () => {
    const impact = costImpact(
      { initialCapital: 1_000, endingEquity: 900, totalNotional: 5_000 },
      { maxBps: 200, steps: 21 },
    );
    expect(impact.breakevenBps).toBeNull();
    expect(impact.warning).toMatch(/never returns/i);
  });

  it("reports null and a warning when there is no traded notional", () => {
    const impact = costImpact(
      { initialCapital: 1_000, endingEquity: 1_200, totalNotional: 0 },
      { maxBps: 200, steps: 21 },
    );
    expect(impact.breakevenBps).toBeNull();
    expect(impact.warning).toMatch(/no traded notional/i);
  });
});

describe("studentTTwoSidedP", () => {
  it("matches known two-sided Student-t p-values", () => {
    expect(studentTTwoSidedP(2.228, 10)).toBeCloseTo(0.05001177181709362, 8);
    expect(studentTTwoSidedP(1, 1)).toBeCloseTo(0.5, 10);
    expect(studentTTwoSidedP(2, 30)).toBeCloseTo(0.05462504496295836, 8);
    expect(studentTTwoSidedP(0, 5)).toBeCloseTo(1, 10);
  });
});

describe("sampleAdequacyScore", () => {
  it("ramps linearly to 1.0 by 30 trades", () => {
    expect(sampleAdequacyScore(0)).toBe(0);
    expect(sampleAdequacyScore(15)).toBeCloseTo(0.5, 12);
    expect(sampleAdequacyScore(30)).toBe(1);
    expect(sampleAdequacyScore(100)).toBe(1);
  });
});

describe("significanceScore", () => {
  it("scores 1 - p for the one-sample t-test that the mean return is not zero", () => {
    const result = significanceScore(SERIES);
    expect(result.tStatistic).toBeCloseTo(0.6078306738548308, 10);
    expect(result.pValue).toBeCloseTo(0.5862251193550212, 10);
    expect(result.score).toBeCloseTo(0.4137748806449788, 10);
  });

  it("scores a strongly significant mean close to 1", () => {
    const result = significanceScore([0.01, 0.02, 0.015, 0.03, 0.025]);
    expect(result.tStatistic).toBeCloseTo(5.656854249492381, 10);
    expect(result.score).toBeCloseTo(0.9951873216699558, 10);
  });

  it("returns nulls for series too small to test", () => {
    expect(significanceScore([0.01]).score).toBeNull();
    expect(significanceScore([0.01]).tStatistic).toBeNull();
    expect(significanceScore([0.01, 0.02]).score).toBeNull();
  });
});

describe("normalityScore", () => {
  it("uses the Jarque-Bera statistic with a chi-square(2) p-value as the score", () => {
    const result = normalityScore(SERIES);
    expect(result.jarqueBera).toBeCloseTo(0.35833929832623374, 10);
    expect(result.pValue).toBeCloseTo(0.8359640667621598, 10);
    expect(result.score).toBeCloseTo(0.8359640667621598, 10);
  });

  it("returns nulls for fewer than four observations", () => {
    expect(normalityScore([1, 2, 3])).toEqual({ jarqueBera: null, pValue: null, score: null });
  });
});

describe("validityTests", () => {
  it("aggregates the three 0..1 validity scores", () => {
    const validity = validityTests(SERIES);
    expect(validity.significance).toBeCloseTo(0.4137748806449788, 10);
    expect(validity.normality).toBeCloseTo(0.8359640667621598, 10);
    expect(validity.sampleAdequacy).toBeCloseTo(4 / 30, 12);
    expect(validity.tradeCount).toBe(4);
    for (const score of [validity.significance, validity.sampleAdequacy, validity.normality]) {
      expect(score).not.toBeNull();
      expect(score as number).toBeGreaterThanOrEqual(0);
      expect(score as number).toBeLessThanOrEqual(1);
    }
  });
});

describe("monthlyRiskReturn", () => {
  const ms = (iso: string) => Date.parse(iso);
  const curve = [
    { timestamp: ms("2025-01-01T00:00:00.000Z"), equity: 1_000 },
    { timestamp: ms("2025-01-15T00:00:00.000Z"), equity: 1_100 },
    { timestamp: ms("2025-02-01T00:00:00.000Z"), equity: 1_050 },
    { timestamp: ms("2025-02-15T00:00:00.000Z"), equity: 1_200 },
  ];

  it("aggregates the equity curve into monthly return vs volatility points", () => {
    const points = monthlyRiskReturn(curve, 1_000);
    expect(points).toHaveLength(2);
    expect(points[0]?.month).toBe("2025-01");
    expect(points[0]?.returnPct).toBeCloseTo(10, 10);
    expect(points[0]?.volatilityPct).toBeCloseTo(7.0710678118654755, 10);
    expect(points[0]?.sharpe).toBeCloseTo(Math.SQRT2, 10);
    expect(points[1]?.month).toBe("2025-02");
    expect(points[1]?.returnPct).toBeCloseTo(9.090909090909093, 8);
    expect(points[1]?.volatilityPct).toBeCloseTo(13.315647178169534, 8);
    expect(points[1]?.sharpe).toBeCloseTo(0.6827237886735769, 8);
  });

  it("returns null volatility and Sharpe for a single-point month", () => {
    const points = monthlyRiskReturn(
      [{ timestamp: ms("2025-01-01T00:00:00.000Z"), equity: 1_000 }],
      1_000,
    );
    expect(points).toEqual([{ month: "2025-01", returnPct: 0, volatilityPct: null, sharpe: null }]);
  });

  it("returns an empty profile for an empty curve", () => {
    expect(monthlyRiskReturn([], 1_000)).toEqual([]);
  });
});

function hasNonFinite(value: unknown): boolean {
  if (typeof value === "number") return !Number.isFinite(value);
  if (Array.isArray(value)) return value.some(hasNonFinite);
  if (value && typeof value === "object") return Object.values(value).some(hasNonFinite);
  return false;
}

describe("annualizationFactor", () => {
  it("derives trades-per-year from the observed frequency", () => {
    const msPerYear = 365.25 * 24 * 3600 * 1000;
    const curve = [
      { timestamp: 0, equity: 1_000 },
      { timestamp: msPerYear, equity: 2_000 },
    ];
    expect(annualizationFactor(curve, 252)).toBeCloseTo(252, 6);
  });

  it("falls back to 252 when the span is unusable", () => {
    expect(annualizationFactor([], 0)).toBe(252);
    expect(annualizationFactor([{ timestamp: 0, equity: 1 }], 10)).toBe(252);
  });
});

describe("computeAnalytics", () => {
  const ms = (iso: string) => Date.parse(iso);
  const input = {
    initialCapital: 1_000,
    endingEquity: 1_200,
    trades: [
      { exitTime: "2025-01-01T01:00:00.000Z", returnPct: 2, netPnl: 20, notional: 1_000 },
      { exitTime: "2025-01-02T01:00:00.000Z", returnPct: -1, netPnl: -10, notional: 1_000 },
      { exitTime: "2025-01-03T01:00:00.000Z", returnPct: 3, netPnl: 30, notional: 1_000 },
    ],
    equityCurve: [
      { timestamp: ms("2024-12-31T23:00:00.000Z"), equity: 1_000 },
      { timestamp: ms("2025-01-01T01:00:00.000Z"), equity: 1_020 },
      { timestamp: ms("2025-01-02T01:00:00.000Z"), equity: 1_010 },
      { timestamp: ms("2025-01-03T01:00:00.000Z"), equity: 1_200 },
    ],
  };

  it("assembles every analytics panel from trades and the equity curve", () => {
    const analytics = computeAnalytics(input, { rollingWindow: 2 });
    expect(analytics.version).toBe(ANALYTICS_VERSION);
    expect(analytics.tradeCount).toBe(3);
    expect(analytics.equityCurve).toHaveLength(4);
    expect(analytics.returns.stats.count).toBe(3);
    expect(analytics.rollingSharpe.window).toBe(2);
    expect(analytics.rollingSharpe.reference).toBe(1);
    expect(analytics.rollingSharpe.points).toHaveLength(2);
    expect(analytics.monteCarlo.seed).toBe(MONTE_CARLO_DEFAULT_SEED);
    expect(analytics.costImpact.totalNotional).toBe(3_000);
    expect(analytics.validity.tradeCount).toBe(3);
    expect(analytics.riskReturn).toHaveLength(2);
    expect(hasNonFinite(analytics)).toBe(false);
  });

  it("is deterministic for identical input (stable outputHash input)", () => {
    expect(computeAnalytics(input)).toEqual(computeAnalytics(input));
  });

  it("returns honest empty states and warnings with no trades", () => {
    const analytics = computeAnalytics({ ...input, trades: [] });
    expect(analytics.tradeCount).toBe(0);
    expect(analytics.equityCurve).toHaveLength(1);
    expect(analytics.rollingSharpe.points).toEqual([]);
    expect(analytics.monteCarlo.successRates.overall).toBe(0);
    expect(analytics.warnings.join(" ")).toMatch(/no closed trades/i);
    expect(hasNonFinite(analytics)).toBe(false);
  });

  it("warns when there are fewer trades than the rolling window", () => {
    const analytics = computeAnalytics(input, { rollingWindow: 12 });
    expect(analytics.rollingSharpe.points).toEqual([]);
    expect(analytics.warnings.join(" ")).toMatch(/rolling sharpe/i);
  });
});
