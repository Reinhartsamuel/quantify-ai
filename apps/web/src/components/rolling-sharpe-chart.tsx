import type { BacktestAnalytics } from "@/lib/api";
import { formatNumber } from "@/lib/format";

type Analytics = NonNullable<BacktestAnalytics>;
type Point = Analytics["rollingSharpe"]["points"][number];

const W = 640;
const H = 260;
const PAD = { top: 16, right: 16, bottom: 28, left: 48 };

/**
 * Rolling Sharpe ratio over the trailing trade window, with a reference line at
 * 1.0. Points whose Sharpe is undefined (zero-variance window) break the line.
 */
export function RollingSharpeChart({
  points,
  window,
  reference,
  periodsPerYear,
}: {
  points: Point[];
  window: number;
  reference: number;
  periodsPerYear: number;
}) {
  const finite = points.filter((point) => point.sharpe !== null) as Array<{
    tradeNumber: number;
    sharpe: number;
  }>;
  if (finite.length < 2) {
    return (
      <div className="empty small">
        Not enough trades for a rolling Sharpe (needs a {window}-trade window).
      </div>
    );
  }
  const all = [...finite.map((point) => point.sharpe), reference, 0];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max > min ? max - min : 1;
  const firstTrade = finite[0]!.tradeNumber;
  const lastTrade = finite.at(-1)!.tradeNumber;
  const tradeSpan = lastTrade - firstTrade || 1;
  const xOf = (trade: number) =>
    PAD.left + ((trade - firstTrade) / tradeSpan) * (W - PAD.left - PAD.right);
  const yOf = (value: number) => PAD.top + (1 - (value - min) / span) * (H - PAD.top - PAD.bottom);

  // Split into segments so a null Sharpe breaks the polyline.
  const segments: Array<Array<[number, number]>> = [];
  for (const point of points) {
    const last = segments.at(-1);
    if (point.sharpe === null) {
      if (last && last.length > 0) segments.push([]);
      continue;
    }
    if (!last || last.length === 0) segments.push([]);
    (segments.at(-1) as Array<[number, number]>).push([xOf(point.tradeNumber), yOf(point.sharpe)]);
  }

  return (
    <div>
      <div className="chart-legend">
        <span className="legend-key">
          Annualized by √{formatNumber(periodsPerYear, 1)} (trades/year)
        </span>
      </div>
      <svg
        className="analytics-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Rolling ${window}-trade Sharpe ratio with a reference line at ${reference}`}
      >
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={yOf(reference)}
          y2={yOf(reference)}
          stroke="var(--warning)"
          strokeWidth={1.5}
          strokeDasharray="5 4"
        />
        <text x={W - PAD.right} y={yOf(reference) - 4} textAnchor="end" className="analytics-axis">
          {formatNumber(reference, 1)}
        </text>
        <line x1={PAD.left} x2={W - PAD.right} y1={yOf(0)} y2={yOf(0)} stroke="var(--chart-grid)" />
        {segments.map((segment) =>
          segment.length > 1 ? (
            <polyline
              key={`seg-${segment[0]?.[0] ?? 0}`}
              points={segment.map(([x, y]) => `${x},${y}`).join(" ")}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2}
            />
          ) : null,
        )}
        <text x={PAD.left - 8} y={yOf(max) + 4} textAnchor="end" className="analytics-axis">
          {formatNumber(max, 1)}
        </text>
        <text x={PAD.left - 8} y={yOf(min) + 4} textAnchor="end" className="analytics-axis">
          {formatNumber(min, 1)}
        </text>
        <text x={PAD.left} y={H - 8} className="analytics-axis">
          Trade {firstTrade}
        </text>
        <text x={W - PAD.right} y={H - 8} textAnchor="end" className="analytics-axis">
          Trade {lastTrade}
        </text>
      </svg>
      <details className="chart-table">
        <summary>View as table</summary>
        <div className="table-wrap" style={{ marginTop: 8 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Trade #</th>
                <th style={{ textAlign: "right" }}>Rolling Sharpe</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.tradeNumber}>
                  <td className="mono">{point.tradeNumber}</td>
                  <td className="num">
                    {point.sharpe === null ? "—" : formatNumber(point.sharpe, 3)}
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
