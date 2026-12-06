import type { BacktestAnalytics } from "@/lib/api";
import { formatNumber } from "@/lib/format";

type Analytics = NonNullable<BacktestAnalytics>;
type Validity = Analytics["validity"];

function toneFor(score: number | null): string {
  if (score === null) return "var(--muted)";
  if (score >= 0.66) return "var(--positive)";
  if (score >= 0.33) return "var(--warning)";
  return "var(--negative)";
}

/** Three 0..1 statistical-validity scores rendered as bars. */
export function ValidityBars({ validity }: { validity: Validity }) {
  const rows: Array<{ label: string; score: number | null; hint: string }> = [
    {
      label: "Significance",
      score: validity.significance,
      hint:
        validity.pValue === null
          ? "Not enough trades for a t-test."
          : `Two-sided t-test that mean return ≠ 0 (p = ${formatNumber(validity.pValue, 3)}, t = ${formatNumber(validity.tStatistic, 2)}). Score = 1 − p.`,
    },
    {
      label: "Sample adequacy",
      score: validity.sampleAdequacy,
      hint: `${validity.tradeCount} trades. Score = min(1, trades / 30).`,
    },
    {
      label: "Normality",
      score: validity.normality,
      hint:
        validity.jarqueBera === null
          ? "Needs at least 4 trades."
          : `Jarque–Bera ${formatNumber(validity.jarqueBera, 3)}. Score = χ²(2) p-value (higher = more normal).`,
    },
  ];

  return (
    <div>
      <div className="mc-bars">
        {rows.map((row) => (
          <div className="mc-row" key={row.label} title={row.hint}>
            <span className="mc-label">{row.label}</span>
            <span className="mc-track">
              <span
                className="mc-fill"
                style={{
                  width: `${row.score === null ? 0 : Math.round(row.score * 100)}%`,
                  background: toneFor(row.score),
                }}
              />
            </span>
            <span className="mc-value mono">
              {row.score === null ? "—" : formatNumber(row.score, 2)}
            </span>
          </div>
        ))}
      </div>
      <details className="chart-table">
        <summary>What do these mean?</summary>
        <ul className="tiny muted" style={{ margin: "8px 0 0 18px", padding: 0 }}>
          {rows.map((row) => (
            <li key={row.label}>
              <strong>{row.label}:</strong> {row.hint}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
