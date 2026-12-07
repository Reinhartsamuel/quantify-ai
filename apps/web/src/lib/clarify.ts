// Interactive clarification for the strategy studio.
//
// The generator may reply with `status: "needs_clarification"` and a short list
// of free-text questions. Rendering those as plain prose is a dead end for the
// user, so we classify each question and offer concrete, clickable answers that
// can be composed back into a refined prompt for a second generation pass.
//
// This module is intentionally framework-free so it can be unit tested under the
// node vitest environment.

export type ClarifyKind = "indicator" | "entry" | "exit" | "timeframe" | "risk" | "unknown";

export type IndicatorKind = "ema" | "sma" | "rsi" | "bollinger" | "unknown";

export type ClarifyChoice = { label: string; value: string };

export type ClarifyContext = {
  /** Indicator kind inferred from an earlier answer, so entry/exit options fit. */
  indicator?: IndicatorKind;
};

export const INDICATOR_CHOICES: ClarifyChoice[] = [
  { label: "EMA crossover", value: "EMA crossover" },
  { label: "SMA crossover", value: "SMA crossover" },
  { label: "RSI mean reversion", value: "RSI mean reversion" },
  { label: "Bollinger bands", value: "Bollinger bands" },
];

export const TIMEFRAME_CHOICES: ClarifyChoice[] = [
  { label: "1 hour (1h)", value: "1h" },
  { label: "4 hours (4h)", value: "4h" },
];

export const RISK_CHOICES: ClarifyChoice[] = [
  {
    label: "90% equity · 5% stop · no take profit",
    value: "use 90% of equity per trade with a 5% stop loss and no take profit",
  },
  {
    label: "50% equity · 3% stop · 6% take profit",
    value: "use 50% of equity per trade with a 3% stop loss and a 6% take profit",
  },
  {
    label: "90% equity · no stop loss",
    value: "use 90% of equity per trade with no stop loss",
  },
];

/** Classify a question so we can attach the right answer options. */
export function classifyQuestion(question: string): ClarifyKind {
  const q = question.toLowerCase();
  if (/\b(timeframe|time frame|time-frame|interval|which period|1h|4h|hourly|daily)\b/.test(q)) {
    return "timeframe";
  }
  // Entry before exit so "trigger the entry, and ... the exit" reads as entry.
  if (/\b(entry|enter|buy|long|going up|goes up|go long)\b/.test(q)) return "entry";
  if (/\b(exit|sell|going down|goes down|take profit|close the position)\b/.test(q)) return "exit";
  if (/\b(indicator|ema|sma|rsi|bollinger|moving average|oscillator|bands?)\b/.test(q)) {
    return "indicator";
  }
  if (/\b(risk|position siz|equity|capital|allocation|stop loss|stop-loss)\b/.test(q)) {
    return "risk";
  }
  return "unknown";
}

/** Infer which indicator an answer refers to, so follow-up options match. */
export function indicatorKindOf(value: string | undefined): IndicatorKind {
  if (!value) return "unknown";
  const v = value.toLowerCase();
  if (/bollinger|band/.test(v)) return "bollinger";
  if (/\brsi\b|relative strength|oversold|overbought/.test(v)) return "rsi";
  if (/\bema\b|exponential moving/.test(v)) return "ema";
  if (/\bsma\b|simple moving/.test(v)) return "sma";
  if (/moving average|cross/.test(v)) return "ema";
  return "unknown";
}

export function entryChoices(kind: IndicatorKind = "unknown"): ClarifyChoice[] {
  switch (kind) {
    case "rsi":
      return [
        { label: "RSI crosses above 30", value: "RSI(14) crosses above 30" },
        { label: "RSI crosses above 50", value: "RSI(14) crosses above 50" },
        { label: "RSI drops below 30", value: "RSI(14) drops below 30" },
      ];
    case "bollinger":
      return [
        {
          label: "Close crosses back above the lower band",
          value: "close crosses back above the lower Bollinger band",
        },
        {
          label: "Close crosses above the middle band",
          value: "close crosses above the middle Bollinger band",
        },
        { label: "Price touches the lower band", value: "price touches the lower Bollinger band" },
      ];
    case "sma":
      return [
        {
          label: "Fast SMA crosses above slow SMA",
          value: "the fast SMA crosses above the slow SMA",
        },
        { label: "Price crosses above the SMA", value: "price crosses above the SMA" },
      ];
    default:
      return [
        {
          label: "Fast EMA crosses above slow EMA",
          value: "the fast EMA crosses above the slow EMA",
        },
        { label: "Price crosses above the EMA", value: "price crosses above the EMA" },
      ];
  }
}

export function exitChoices(kind: IndicatorKind = "unknown"): ClarifyChoice[] {
  switch (kind) {
    case "rsi":
      return [
        { label: "RSI rises above 70", value: "RSI(14) rises above 70" },
        { label: "RSI falls back below 30", value: "RSI(14) falls back below 30" },
      ];
    case "bollinger":
      return [
        {
          label: "Close crosses above the upper band",
          value: "close crosses above the upper Bollinger band",
        },
        {
          label: "Close crosses below the middle band",
          value: "close crosses below the middle Bollinger band",
        },
      ];
    case "sma":
      return [
        {
          label: "Fast SMA crosses below slow SMA",
          value: "the fast SMA crosses below the slow SMA",
        },
      ];
    default:
      return [
        {
          label: "Fast EMA crosses below slow EMA",
          value: "the fast EMA crosses below the slow EMA",
        },
        { label: "Fixed % take profit", value: "exit at a fixed 8% take profit" },
      ];
  }
}

/** Answer options for a question; empty means free-text only. */
export function choicesFor(question: string, context: ClarifyContext = {}): ClarifyChoice[] {
  switch (classifyQuestion(question)) {
    case "timeframe":
      return TIMEFRAME_CHOICES;
    case "indicator":
      return INDICATOR_CHOICES;
    case "entry":
      return entryChoices(context.indicator);
    case "exit":
      return exitChoices(context.indicator);
    case "risk":
      return RISK_CHOICES;
    default:
      return [];
  }
}

const KIND_LABEL: Record<ClarifyKind, string> = {
  indicator: "Indicator",
  entry: "Entry trigger",
  exit: "Exit trigger",
  timeframe: "Timeframe",
  risk: "Risk",
  unknown: "Detail",
};

/**
 * Fold the user's answers back into the original prompt so a second generation
 * pass has the missing detail. The indicator keyword is preserved verbatim
 * (e.g. "EMA"), which the deterministic template provider keys off.
 */
export function composeRefinedPrompt(
  original: string,
  answers: Array<{ question: string; answer: string }>,
): string {
  const base = original.trim().replace(/\s+/g, " ");
  const details = answers
    .map((entry) => ({ kind: classifyQuestion(entry.question), answer: entry.answer.trim() }))
    .filter((entry) => entry.answer.length > 0);
  if (details.length === 0) return base;
  const lines = details.map((entry, index) => {
    const label =
      KIND_LABEL[entry.kind] === "Detail" ? `Detail ${index + 1}` : KIND_LABEL[entry.kind];
    return `- ${label}: ${entry.answer}`;
  });
  return `${base}\n\nRefined details:\n${lines.join("\n")}`;
}

/** True once every question has a non-empty answer. */
export function allAnswered(
  questions: string[],
  answers: Record<number, string | undefined>,
): boolean {
  return (
    questions.length > 0 &&
    questions.every((_, index) => (answers[index] ?? "").trim().length > 0)
  );
}
