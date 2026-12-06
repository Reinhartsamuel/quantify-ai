"use client";

import { useEffect, useMemo, useRef } from "react";
import type { CandleDto, TradeDto } from "@/lib/api";
import { formatDateTime, formatIdr, formatNumber } from "@/lib/format";

type MarkerPosition = "aboveBar" | "belowBar";
type MarkerShape = "arrowUp" | "arrowDown";

type ChartMarker = {
  time: number;
  position: MarkerPosition;
  color: string;
  shape: MarkerShape;
  text: string;
};

/**
 * Embedded TradingView lightweight-charts candlestick chart of the exact OHLCV
 * series the backtest ran on, with the strategy's BUY/SELL fills overlaid as
 * markers at the candle timestamp and price the engine recorded.
 */
export function BacktestCandleChart({
  candles,
  trades,
  symbol,
  timeframe,
  provider,
  label,
}: {
  candles: CandleDto[];
  trades: TradeDto[];
  symbol?: string | null;
  timeframe?: string | null;
  provider?: string | null;
  label?: string;
}) {
  const container = useRef<HTMLDivElement | null>(null);

  const series = useMemo(
    () =>
      candles.map((candle) => ({
        time: Math.floor(candle.timestamp / 1000),
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: candle.volume,
      })),
    [candles],
  );

  // Trade fills keyed by candle time (seconds) so markers always snap onto a
  // bar that exists in the series.
  const markers = useMemo<ChartMarker[]>(() => {
    if (series.length === 0) return [];
    const times = new Set(series.map((point) => point.time));
    const sorted = [...series].sort((left, right) => left.time - right.time).map((p) => p.time);
    const snap = (seconds: number): number => {
      if (times.has(seconds)) return seconds;
      let candidate = sorted[0] as number;
      for (const time of sorted) {
        if (time <= seconds) candidate = time;
        else break;
      }
      return candidate;
    };
    const result: ChartMarker[] = [];
    for (const trade of trades) {
      const entrySeconds = Math.floor(Date.parse(trade.entryTime) / 1000);
      const exitSeconds = Math.floor(Date.parse(trade.exitTime) / 1000);
      const long = trade.side === "long";
      result.push({
        time: snap(entrySeconds),
        position: long ? "belowBar" : "aboveBar",
        color: "var(--positive)",
        shape: long ? "arrowUp" : "arrowDown",
        text: `BUY ${trade.sequenceNumber}`,
      });
      result.push({
        time: snap(exitSeconds),
        position: long ? "aboveBar" : "belowBar",
        color: "var(--negative)",
        shape: long ? "arrowDown" : "arrowUp",
        text: `SELL ${trade.sequenceNumber}`,
      });
    }
    return result.sort((left, right) => left.time - right.time);
  }, [series, trades]);

  useEffect(() => {
    const element = container.current;
    if (!element || series.length === 0) return;
    let disposed = false;
    let chart: import("lightweight-charts").IChartApi | null = null;
    let resizeObserver: ResizeObserver | null = null;

    void import("lightweight-charts").then(({ createChart, LineStyle, ColorType }) => {
      if (disposed) return;
      const styles = getComputedStyle(document.documentElement);
      const positive = styles.getPropertyValue("--positive").trim() || "#16a34a";
      const negative = styles.getPropertyValue("--negative").trim() || "#dc2626";
      const muted = styles.getPropertyValue("--muted").trim();
      const line = styles.getPropertyValue("--line").trim();
      const grid = styles.getPropertyValue("--chart-grid").trim();

      chart = createChart(element, {
        width: element.clientWidth,
        height: element.clientHeight,
        layout: {
          background: { type: ColorType.Solid, color: "transparent" },
          textColor: muted,
          fontFamily: "IBM Plex Mono, monospace",
          fontSize: 11,
        },
        grid: {
          vertLines: { color: grid, style: LineStyle.Dotted },
          horzLines: { color: grid, style: LineStyle.Dotted },
        },
        rightPriceScale: { borderColor: line, scaleMargins: { top: 0.1, bottom: 0.28 } },
        timeScale: { borderColor: line, timeVisible: true, secondsVisible: false },
        crosshair: { mode: 0 },
        localization: { priceFormatter: (value: number) => formatIdr(value, true) },
      });

      const candleSeries = chart.addCandlestickSeries({
        upColor: positive,
        downColor: negative,
        borderUpColor: positive,
        borderDownColor: negative,
        wickUpColor: positive,
        wickDownColor: negative,
        priceLineVisible: false,
      });
      candleSeries.setData(
        series.map((point) => ({
          time: point.time as import("lightweight-charts").UTCTimestamp,
          open: point.open,
          high: point.high,
          low: point.low,
          close: point.close,
        })),
      );
      if (markers.length > 0) {
        candleSeries.setMarkers(
          markers.map((marker) => ({
            time: marker.time as import("lightweight-charts").UTCTimestamp,
            position: marker.position,
            color: marker.color,
            shape: marker.shape,
            text: marker.text,
            size: 1,
          })),
        );
      }

      const volumeSeries = chart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "volume",
        lastValueVisible: false,
        priceLineVisible: false,
      });
      volumeSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      volumeSeries.setData(
        series.map((point) => ({
          time: point.time as import("lightweight-charts").UTCTimestamp,
          value: point.volume,
          color: point.close >= point.open ? `${positive}55` : `${negative}55`,
        })),
      );

      chart.timeScale().fitContent();
      resizeObserver = new ResizeObserver(() => {
        if (chart) chart.applyOptions({ width: element.clientWidth, height: element.clientHeight });
      });
      resizeObserver.observe(element);
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      chart?.remove();
    };
  }, [series, markers]);

  if (candles.length === 0) {
    return <div className="empty small">No OHLCV candles are available for this backtest.</div>;
  }

  return (
    <div>
      <div className="chart-legend">
        <span className="legend-key">
          <span className="legend-swatch legend-buy" aria-hidden /> BUY entry
        </span>
        <span className="legend-key">
          <span className="legend-swatch legend-sell" aria-hidden /> SELL exit
        </span>
        <span className="tiny muted">
          {symbol ?? "—"} · {timeframe ?? "—"} · {provider ?? "—"} ·{" "}
          {candles.length.toLocaleString()} candles
        </span>
      </div>
      <div
        ref={container}
        className="chart-frame chart-frame-lg"
        role="img"
        aria-label={label ?? `${symbol ?? "Price"} candlestick chart with strategy trade markers`}
      />
      {trades.length > 0 ? (
        <details className="chart-table">
          <summary>View trade markers as table ({trades.length})</summary>
          <div className="table-wrap" style={{ marginTop: 8 }}>
            <table className="data">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Side</th>
                  <th>Fill</th>
                  <th>Time (UTC)</th>
                  <th style={{ textAlign: "right" }}>Price</th>
                </tr>
              </thead>
              <tbody>
                {trades.flatMap((trade) => [
                  <tr key={`${trade.sequenceNumber}-in`}>
                    <td className="mono">{trade.sequenceNumber}</td>
                    <td className="positive">BUY</td>
                    <td className="small muted">entry</td>
                    <td className="mono tiny">{formatDateTime(trade.entryTime)}</td>
                    <td className="num">{formatIdr(trade.entryPrice)}</td>
                  </tr>,
                  <tr key={`${trade.sequenceNumber}-out`}>
                    <td className="mono">{trade.sequenceNumber}</td>
                    <td className="negative">SELL</td>
                    <td className="small muted">{trade.exitReason.replace(/_/g, " ")}</td>
                    <td className="mono tiny">{formatDateTime(trade.exitTime)}</td>
                    <td className="num">{formatIdr(trade.exitPrice)}</td>
                  </tr>,
                ])}
              </tbody>
            </table>
          </div>
        </details>
      ) : (
        <p className="tiny muted" style={{ marginTop: 8 }}>
          No trades were triggered in this range, so the chart shows price only.
        </p>
      )}
      <p className="tiny muted" style={{ marginTop: 6 }}>
        Volume is shown in the lower band. Markers sit on the exact candle the engine executed on
        (next-candle-open fills).
      </p>
      <span className="sr-only">{formatNumber(candles.length, 0)} candles rendered.</span>
    </div>
  );
}
