import type { BacktestAnalytics } from "@/lib/api";
import { formatIdr, formatNumber } from "@/lib/format";

type Analytics = NonNullable<BacktestAnalytics>;
type Impact = Analytics["costImpact"];

const W = 640;
const H = 260;
const PAD = { top: 16, right: 16, bottom: 30, left: 68 };

/**
 * Ending equity as a function of an additional round-trip transaction cost (bps),
 * with the initial-capital line and the breakeven marker.
 */
export function CostImpactChart({ impact }: { impact: Impact }) {
  const { sweepBps, sweepEquity, initialCapital, endingEquity, breakevenBps } = impact;
  if (sweepBps.length < 2) {
    return <div className="empty small">No cost sweep is available for this run.</div>;
  }
  const min = Math.min(...sweepEquity, initialCapital);
  const max = Math.max(...sweepEquity, initialCapital);
  const span = max > min ? max - min : 1;
  const xOf = (bps: number) =>
    PAD.left + (bps / (sweepBps.at(-1) || 1)) * (W - PAD.left - PAD.right);
  const yOf = (value: number) => PAD.top + (1 - (value - min) / span) * (H - PAD.top - PAD.bottom);
  const path = sweepBps
    .map((bps, index) => `${xOf(bps)},${yOf(sweepEquity[index] as number)}`)
    .join(" ");

  return (
    <div>
      <div className="chart-legend">
        <span className="legend-key">
          <span className="legend-swatch" style={{ background: "var(--accent)" }} /> Ending equity
        </span>
        <span className="legend-key">
          <span className="legend-swatch" style={{ background: "var(--muted)" }} /> Initial capital
        </span>
        {breakevenBps !== null ? (
          <span className="legend-key">
            <span className="legend-swatch" style={{ background: "var(--positive)" }} /> Breakeven{" "}
            {formatNumber(breakevenBps, 1)} bps
          </span>
        ) : null}
      </div>
      <svg
        className="analytics-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Ending equity versus additional transaction cost in basis points"
      >
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={yOf(initialCapital)}
          y2={yOf(initialCapital)}
          stroke="var(--muted)"
          strokeDasharray="5 4"
        />
        <text
          x={PAD.left - 8}
          y={yOf(initialCapital) + 4}
          textAnchor="end"
          className="analytics-axis"
        >
          {formatIdr(initialCapital, true)}
        </text>
        <text x={PAD.left - 8} y={yOf(max) + 4} textAnchor="end" className="analytics-axis">
          {formatIdr(max, true)}
        </text>
        <polyline points={path} fill="none" stroke="var(--accent)" strokeWidth={2} />
        {breakevenBps !== null && breakevenBps <= (sweepBps.at(-1) ?? 0) ? (
          <g>
            <circle cx={xOf(breakevenBps)} cy={yOf(initialCapital)} r={4} fill="var(--positive)" />
            <line
              x1={xOf(breakevenBps)}
              x2={xOf(breakevenBps)}
              y1={PAD.top}
              y2={H - PAD.bottom}
              stroke="var(--positive)"
              strokeDasharray="3 3"
            />
          </g>
        ) : null}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={H - PAD.bottom}
          y2={H - PAD.bottom}
          stroke="var(--line)"
        />
        <text x={PAD.left} y={H - 10} className="analytics-axis">
          0 bps
        </text>
        <text x={W - PAD.right} y={H - 10} textAnchor="end" className="analytics-axis">
          {formatNumber(sweepBps.at(-1) ?? 0, 0)} bps
        </text>
      </svg>
      <p className="tiny muted">
        Baseline ending equity {formatIdr(endingEquity)}.{" "}
        {breakevenBps === null
          ? (impact.warning ?? "No breakeven cost within the sweep.")
          : `Ending equity returns to the initial capital at about ${formatNumber(breakevenBps, 1)} bps of additional round-trip cost.`}
      </p>
    </div>
  );
}
