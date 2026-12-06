import type { BacktestAnalytics } from "@/lib/api";
import { formatNumber, formatPct } from "@/lib/format";

type Analytics = NonNullable<BacktestAnalytics>;
type Bin = Analytics["returns"]["histogram"][number];
type Stats = Analytics["returns"]["stats"];

const W = 640;
const H = 260;
const PAD = { top: 16, right: 16, bottom: 34, left: 40 };

/** Per-trade return histogram with dashed mean and 5th/95th percentile markers. */
export function ReturnsHistogram({
  bins,
  stats,
  p5,
  p95,
  mean,
}: {
  bins: Bin[];
  stats: Stats;
  p5: number | null;
  p95: number | null;
  mean: number | null;
}) {
  if (bins.length === 0 || stats.count === 0) {
    return <div className="empty small">No closed trades to build a distribution.</div>;
  }
  const maxCount = Math.max(...bins.map((bin) => bin.count), 1);
  const lo = bins[0]?.from ?? 0;
  const hi = bins.at(-1)?.to ?? 1;
  const span = hi > lo ? hi - lo : 1;
  const barWidth = (W - PAD.left - PAD.right) / bins.length;
  const xOf = (value: number) => PAD.left + ((value - lo) / span) * (W - PAD.left - PAD.right);
  const yOf = (count: number) => PAD.top + (1 - count / maxCount) * (H - PAD.top - PAD.bottom);

  const markers: Array<{ value: number | null; label: string; color: string }> = [
    { value: p5, label: "5th pct", color: "var(--warning)" },
    { value: mean, label: "Mean", color: "var(--accent)" },
    { value: p95, label: "95th pct", color: "var(--positive)" },
  ];

  return (
    <div>
      <div className="chart-legend">
        <span className="legend-key">Histogram of per-trade returns ({stats.count} trades)</span>
      </div>
      <svg
        className="analytics-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Histogram of per-trade returns with mean and percentile markers"
      >
        {bins.map((bin, index) => (
          <rect
            key={bin.from}
            x={PAD.left + index * barWidth + 1}
            y={yOf(bin.count)}
            width={Math.max(1, barWidth - 2)}
            height={Math.max(0, H - PAD.bottom - yOf(bin.count))}
            fill="var(--accent-soft)"
            stroke="var(--accent)"
            strokeWidth={0.5}
          >
            <title>{`${formatPct(bin.from * 100, 2)} to ${formatPct(bin.to * 100, 2)}: ${bin.count} trades`}</title>
          </rect>
        ))}
        {markers.map((marker) =>
          marker.value === null ? null : (
            <g key={marker.label}>
              <line
                x1={xOf(marker.value)}
                x2={xOf(marker.value)}
                y1={PAD.top}
                y2={H - PAD.bottom}
                stroke={marker.color}
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              <text x={xOf(marker.value) + 3} y={PAD.top + 10} className="analytics-axis">
                {marker.label}
              </text>
            </g>
          ),
        )}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={H - PAD.bottom}
          y2={H - PAD.bottom}
          stroke="var(--line)"
        />
        <text x={PAD.left} y={H - 12} className="analytics-axis">
          {formatPct(lo * 100, 1)}
        </text>
        <text x={W - PAD.right} y={H - 12} textAnchor="end" className="analytics-axis">
          {formatPct(hi * 100, 1)}
        </text>
        <text x={PAD.left} y={PAD.top - 4} className="analytics-axis">
          {maxCount} trades
        </text>
      </svg>
      <dl className="kv analytics-stats">
        <dt>Mean</dt>
        <dd>{formatPct((mean ?? 0) * 100, 3)}</dd>
        <dt>Median</dt>
        <dd>{stats.median === null ? "—" : formatPct(stats.median * 100, 3)}</dd>
        <dt>Std dev</dt>
        <dd>{stats.std === null ? "—" : formatPct(stats.std * 100, 3)}</dd>
        <dt>Min / Max</dt>
        <dd>
          {stats.min === null ? "—" : formatPct(stats.min * 100, 2)} /{" "}
          {stats.max === null ? "—" : formatPct(stats.max * 100, 2)}
        </dd>
        <dt>Skew</dt>
        <dd>{stats.skew === null ? "—" : formatNumber(stats.skew, 3)}</dd>
        <dt>Excess kurtosis</dt>
        <dd>{stats.kurtosis === null ? "—" : formatNumber(stats.kurtosis, 3)}</dd>
        <dt>5th / 95th pct</dt>
        <dd>
          {p5 === null ? "—" : formatPct(p5 * 100, 2)} /{" "}
          {p95 === null ? "—" : formatPct(p95 * 100, 2)}
        </dd>
      </dl>
    </div>
  );
}
