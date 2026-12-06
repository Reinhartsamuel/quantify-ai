import type { BacktestAnalytics } from "@/lib/api";
import { formatIdr, formatNumber } from "@/lib/format";

type Analytics = NonNullable<BacktestAnalytics>;
type Point = Analytics["equityCurve"][number];

const W = 640;
const H = 280;
const PAD = { top: 16, right: 16, bottom: 28, left: 68 };

/**
 * Trade-based equity curve with the running peak-equity line and a shaded
 * drawdown band between them. The x-axis is the trade number (0..N), not
 * wall-clock time.
 */
export function DrawdownChart({
  points,
  initialCapital,
}: {
  points: Point[];
  initialCapital: number | null;
}) {
  if (points.length < 2) {
    return <div className="empty small">Not enough trades to plot an equity curve.</div>;
  }
  const xs = (index: number) =>
    PAD.left + (index / (points.length - 1)) * (W - PAD.left - PAD.right);
  const values = points.flatMap((point) => [
    point.equity,
    point.peak,
    initialCapital ?? point.peak,
  ]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max > min ? max - min : 1;
  const ys = (value: number) => PAD.top + (1 - (value - min) / span) * (H - PAD.top - PAD.bottom);

  const equityPath = points.map((point, index) => `${xs(index)},${ys(point.equity)}`).join(" ");
  const peakPath = points.map((point, index) => `${xs(index)},${ys(point.peak)}`).join(" ");
  const bandPath = [
    ...points.map((point, index) => `${xs(index)},${ys(point.peak)}`),
    ...[...points]
      .reverse()
      .map((point, index) => `${xs(points.length - 1 - index)},${ys(point.equity)}`),
  ].join(" ");
  const gridValues = [max, min + span / 2, min];

  return (
    <div>
      <div className="chart-legend">
        <span className="legend-key">
          <span className="legend-swatch" style={{ background: "var(--accent)" }} /> Equity
        </span>
        <span className="legend-key">
          <span className="legend-swatch" style={{ background: "var(--muted)" }} /> Peak equity
        </span>
        <span className="legend-key">
          <span className="legend-swatch" style={{ background: "var(--negative-soft)" }} /> Drawdown
        </span>
      </div>
      <svg
        className="analytics-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Trade-based equity curve with peak line and shaded drawdown band"
      >
        {gridValues.map((value) => (
          <g key={value}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={ys(value)}
              y2={ys(value)}
              stroke="var(--chart-grid)"
              strokeDasharray="2 3"
            />
            <text x={PAD.left - 8} y={ys(value) + 4} textAnchor="end" className="analytics-axis">
              {formatIdr(value, true)}
            </text>
          </g>
        ))}
        <polygon points={bandPath} fill="var(--negative-soft)" opacity={0.7} />
        <polyline
          points={peakPath}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={1.5}
          strokeDasharray="5 4"
        />
        <polyline points={equityPath} fill="none" stroke="var(--accent)" strokeWidth={2} />
        <text x={W - PAD.right} y={H - 8} textAnchor="end" className="analytics-axis">
          {points.length - 1} trades
        </text>
        <text x={PAD.left} y={H - 8} className="analytics-axis">
          Trade #
        </text>
      </svg>
      <details className="chart-table">
        <summary>View as table</summary>
        <div className="table-wrap" style={{ marginTop: 8 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Trade #</th>
                <th style={{ textAlign: "right" }}>Equity</th>
                <th style={{ textAlign: "right" }}>Peak</th>
                <th style={{ textAlign: "right" }}>Drawdown</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.tradeNumber}>
                  <td className="mono">{point.tradeNumber}</td>
                  <td className="num">{formatIdr(point.equity)}</td>
                  <td className="num muted">{formatIdr(point.peak)}</td>
                  <td className="num">{`${formatNumber(point.drawdownPct, 2)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
