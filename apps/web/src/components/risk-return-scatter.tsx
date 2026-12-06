import type { BacktestAnalytics } from "@/lib/api";
import { formatNumber, formatPct } from "@/lib/format";

type Analytics = NonNullable<BacktestAnalytics>;
type Point = Analytics["riskReturn"][number];

const W = 640;
const H = 280;
const PAD = { top: 16, right: 20, bottom: 34, left: 56 };

/** Monthly return (y) versus within-month volatility (x), coloured by Sharpe. */
export function RiskReturnScatter({ points }: { points: Point[] }) {
  const usable = points.filter(
    (point) => point.volatilityPct !== null && point.volatilityPct > 0,
  ) as Array<Point & { volatilityPct: number }>;
  if (usable.length === 0) {
    return (
      <div className="empty small">
        Not enough monthly history to plot a risk-return profile (needs at least two equity points
        in a month).
      </div>
    );
  }
  const xs = usable.map((point) => point.volatilityPct);
  const ys = usable.map((point) => point.returnPct);
  const xMin = Math.min(0, ...xs);
  const xMax = Math.max(...xs);
  const yMin = Math.min(0, ...ys);
  const yMax = Math.max(0, ...ys);
  const xSpan = xMax > xMin ? xMax - xMin : 1;
  const ySpan = yMax > yMin ? yMax - yMin : 1;
  const pxOf = (value: number) => PAD.left + ((value - xMin) / xSpan) * (W - PAD.left - PAD.right);
  const pyOf = (value: number) =>
    PAD.top + (1 - (value - yMin) / ySpan) * (H - PAD.top - PAD.bottom);

  return (
    <div>
      <div className="chart-legend">
        <span className="legend-key">
          <span className="legend-swatch" style={{ background: "var(--positive)" }} /> Sharpe &gt; 0
        </span>
        <span className="legend-key">
          <span className="legend-swatch" style={{ background: "var(--negative)" }} /> Sharpe ≤ 0
        </span>
      </div>
      <svg
        className="analytics-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Scatter of monthly return versus monthly volatility"
      >
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={pyOf(0)}
          y2={pyOf(0)}
          stroke="var(--chart-grid)"
        />
        <line
          x1={pxOf(0)}
          x2={pxOf(0)}
          y1={PAD.top}
          y2={H - PAD.bottom}
          stroke="var(--chart-grid)"
        />
        {usable.map((point) => (
          <circle
            key={point.month}
            cx={pxOf(point.volatilityPct)}
            cy={pyOf(point.returnPct)}
            r={5}
            fill={(point.sharpe ?? 0) > 0 ? "var(--positive)" : "var(--negative)"}
            opacity={0.85}
          >
            <title>{`${point.month}: return ${formatPct(point.returnPct, 2)}, vol ${formatPct(point.volatilityPct, 2)}`}</title>
          </circle>
        ))}
        <text x={PAD.left - 8} y={pyOf(yMax) + 4} textAnchor="end" className="analytics-axis">
          {formatPct(yMax, 1)}
        </text>
        <text x={PAD.left - 8} y={pyOf(yMin) + 4} textAnchor="end" className="analytics-axis">
          {formatPct(yMin, 1)}
        </text>
        <text x={PAD.left} y={H - 10} className="analytics-axis">
          Monthly volatility →
        </text>
        <text x={W - PAD.right} y={H - 10} textAnchor="end" className="analytics-axis">
          {formatNumber(xMax, 1)}%
        </text>
      </svg>
      <details className="chart-table">
        <summary>View as table</summary>
        <div className="table-wrap" style={{ marginTop: 8 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Month</th>
                <th style={{ textAlign: "right" }}>Return</th>
                <th style={{ textAlign: "right" }}>Volatility</th>
                <th style={{ textAlign: "right" }}>Sharpe</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.month}>
                  <td className="mono">{point.month}</td>
                  <td className="num">{formatPct(point.returnPct, 2)}</td>
                  <td className="num">
                    {point.volatilityPct === null ? "—" : formatPct(point.volatilityPct, 2)}
                  </td>
                  <td className="num">
                    {point.sharpe === null ? "—" : formatNumber(point.sharpe, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
