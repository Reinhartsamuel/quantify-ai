import type { BacktestAnalytics } from "@/lib/api";
import { formatNumber } from "@/lib/format";

type Analytics = NonNullable<BacktestAnalytics>;
type Rates = Analytics["monteCarlo"]["successRates"];

const ROWS: Array<{ key: keyof Rates; label: string; tone: string }> = [
  { key: "positiveReturn", label: "Positive total return", tone: "var(--positive)" },
  { key: "positiveSharpe", label: "Positive Sharpe", tone: "var(--accent)" },
  { key: "survivable", label: "Survivable (max DD < 50%)", tone: "var(--warning)" },
  { key: "overall", label: "Overall success", tone: "var(--ink)" },
];

/** Bootstrap Monte-Carlo success rates as horizontal bars. */
export function MonteCarloBars({
  rates,
  simulations,
  seed,
}: {
  rates: Rates;
  simulations: number;
  seed: number;
}) {
  return (
    <div>
      <p className="tiny muted" style={{ marginTop: 0 }}>
        {simulations.toLocaleString()} bootstrap resamples of the trade sequence (seed {seed}).
      </p>
      <div className="mc-bars">
        {ROWS.map((row) => {
          const value = rates[row.key];
          const pct = Math.round(value * 1000) / 10;
          return (
            <div className="mc-row" key={row.key}>
              <span className="mc-label">{row.label}</span>
              <span className="mc-track">
                <span
                  className="mc-fill"
                  style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: row.tone }}
                />
              </span>
              <span className="mc-value mono">{formatNumber(pct, 1)}%</span>
            </div>
          );
        })}
      </div>
      <details className="chart-table">
        <summary>View as table</summary>
        <div className="table-wrap" style={{ marginTop: 8 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Scenario</th>
                <th style={{ textAlign: "right" }}>Success rate</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}</td>
                  <td className="num">{formatNumber(rates[row.key] * 100, 1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
