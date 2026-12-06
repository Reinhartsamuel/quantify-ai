import type { ReactNode } from "react";
import { DrawdownChart } from "@/components/analytics-drawdown-chart";
import { CostImpactChart } from "@/components/cost-impact-chart";
import { MonteCarloBars } from "@/components/monte-carlo-bars";
import { ReturnsHistogram } from "@/components/returns-histogram";
import { RiskReturnScatter } from "@/components/risk-return-scatter";
import { RollingSharpeChart } from "@/components/rolling-sharpe-chart";
import { ValidityBars } from "@/components/validity-bars";
import type { BacktestAnalytics } from "@/lib/api";

type Analytics = NonNullable<BacktestAnalytics>;

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="card card-pad analytics-panel">
      <div className="analytics-panel-head">
        <h3>{title}</h3>
        <p className="tiny muted">{description}</p>
      </div>
      {children}
    </div>
  );
}

/**
 * The backtest analytics dashboard: drawdowns, returns distribution, rolling
 * Sharpe, Monte-Carlo success, cost impact, statistical validity and the monthly
 * risk-return profile. Every panel degrades to an honest empty state when the
 * run is too small to support it.
 */
export function BacktestAnalyticsPanel({
  analytics,
  initialCapital,
}: {
  analytics: Analytics;
  initialCapital: number | null;
}) {
  const closedTrades = analytics.tradeCount;

  if (closedTrades === 0) {
    return (
      <div className="notice notice-warning">
        This run closed no trades, so there are no trade-level analytics to show. Try a longer date
        range or a different rule.
      </div>
    );
  }

  return (
    <>
      <Panel
        title="Equity and drawdowns"
        description="Equity sampled at each trade exit, with the running peak-equity line and the shaded drawdown band."
      >
        <DrawdownChart points={analytics.equityCurve} initialCapital={initialCapital} />
      </Panel>

      <div className="grid-2">
        <Panel
          title="Returns distribution"
          description="Per-trade return histogram with the mean and 5th / 95th percentile markers."
        >
          <ReturnsHistogram
            bins={analytics.returns.histogram}
            stats={analytics.returns.stats}
            p5={analytics.returns.p5}
            p95={analytics.returns.p95}
            mean={analytics.returns.mean}
          />
        </Panel>

        <Panel
          title={`Rolling Sharpe (${analytics.rollingSharpe.window} trades)`}
          description="Annualized rolling Sharpe over the trailing window, with a reference line at 1.0."
        >
          <RollingSharpeChart
            points={analytics.rollingSharpe.points}
            window={analytics.rollingSharpe.window}
            reference={analytics.rollingSharpe.reference}
            periodsPerYear={analytics.rollingSharpe.periodsPerYear}
          />
        </Panel>
      </div>

      <div className="grid-2">
        <Panel
          title="Monte Carlo success rates"
          description="Share of bootstrap resamples that end positive, have a positive Sharpe, and survive a 50% drawdown."
        >
          <MonteCarloBars
            rates={analytics.monteCarlo.successRates}
            simulations={analytics.monteCarlo.simulations}
            seed={analytics.monteCarlo.seed}
          />
        </Panel>

        <Panel
          title="Transaction cost impact"
          description="Ending equity as an additional round-trip cost is swept from 0 upward; the marker is the breakeven."
        >
          <CostImpactChart impact={analytics.costImpact} />
        </Panel>
      </div>

      <div className="grid-2">
        <Panel
          title="Statistical validity"
          description="0–1 scores: significance of the mean return, sample adequacy, and return normality."
        >
          <ValidityBars validity={analytics.validity} />
        </Panel>

        <Panel
          title="Risk-return profile (monthly)"
          description="Each point is a calendar month: return versus within-month volatility, coloured by Sharpe."
        >
          <RiskReturnScatter points={analytics.riskReturn} />
        </Panel>
      </div>

      {analytics.warnings.length > 0 ? (
        <div className="notice notice-warning" style={{ marginTop: 4 }}>
          <strong>Analytics notes</strong>
          <ul style={{ margin: "6px 0 0 18px", padding: 0 }}>
            {analytics.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
