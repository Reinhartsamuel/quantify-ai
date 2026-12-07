import { describe, expect, it } from "vitest";
import { TemplateProvider } from "@quantify/ai";
import { parseStrategySpec } from "@quantify/strategy-spec";
import {
  allAnswered,
  choicesFor,
  classifyQuestion,
  composeRefinedPrompt,
  exitChoices,
  indicatorKindOf,
} from "./clarify";

// These are the exact questions the deterministic template provider returns for
// a vague prompt (packages/ai/src/template.ts). The studio must turn them into
// something the user can actually click.
const VAGUE_QUESTIONS = [
  "Which indicator should the strategy use: EMA, SMA, RSI, or Bollinger bands?",
  "What should trigger the entry?",
  "What should trigger the exit?",
];

describe("classifyQuestion", () => {
  it("detects the indicator question", () => {
    expect(classifyQuestion(VAGUE_QUESTIONS[0]!)).toBe("indicator");
  });

  it("detects entry and exit triggers", () => {
    expect(classifyQuestion(VAGUE_QUESTIONS[1]!)).toBe("entry");
    expect(classifyQuestion(VAGUE_QUESTIONS[2]!)).toBe("exit");
  });

  it("detects timeframe questions", () => {
    expect(classifyQuestion("What timeframe should the strategy use?")).toBe("timeframe");
  });

  it("treats going up / going down as entry / exit", () => {
    expect(classifyQuestion("Which indicator or price rule defines going up?")).toBe("entry");
    expect(classifyQuestion("Which indicator or price rule defines going down?")).toBe("exit");
  });
});

describe("choicesFor", () => {
  it("offers the four indicators for the indicator question", () => {
    const labels = choicesFor(VAGUE_QUESTIONS[0]!).map((choice) => choice.label);
    expect(labels).toEqual(["EMA crossover", "SMA crossover", "RSI mean reversion", "Bollinger bands"]);
  });

  it("adapts entry choices to a previously chosen indicator", () => {
    const rsiEntry = choicesFor(VAGUE_QUESTIONS[1]!, { indicator: "rsi" }).map((c) => c.label);
    expect(rsiEntry.some((label) => label.includes("RSI"))).toBe(true);

    const emaEntry = choicesFor(VAGUE_QUESTIONS[1]!, { indicator: "ema" }).map((c) => c.label);
    expect(emaEntry.some((label) => label.includes("EMA"))).toBe(true);
  });

  it("returns no options for an unclassifiable question", () => {
    expect(choicesFor("What is your favourite colour?")).toEqual([]);
  });
});

describe("indicatorKindOf", () => {
  it("maps indicator answers to a kind", () => {
    expect(indicatorKindOf("EMA crossover")).toBe("ema");
    expect(indicatorKindOf("SMA crossover")).toBe("sma");
    expect(indicatorKindOf("RSI mean reversion")).toBe("rsi");
    expect(indicatorKindOf("Bollinger bands")).toBe("bollinger");
    expect(indicatorKindOf(undefined)).toBe("unknown");
  });
});

describe("allAnswered", () => {
  it("is false until every question has an answer", () => {
    expect(allAnswered(VAGUE_QUESTIONS, {})).toBe(false);
    expect(allAnswered(VAGUE_QUESTIONS, { 0: "EMA crossover", 1: "", 2: "x" })).toBe(false);
    expect(allAnswered(VAGUE_QUESTIONS, { 0: "EMA crossover", 1: "a", 2: "b" })).toBe(true);
  });
});

describe("composeRefinedPrompt", () => {
  it("folds answers into the original prompt as labelled details", () => {
    const refined = composeRefinedPrompt("Buy when it goes up and sell when it goes down.", [
      { question: VAGUE_QUESTIONS[0]!, answer: "EMA crossover" },
      { question: VAGUE_QUESTIONS[1]!, answer: "the fast EMA crosses above the slow EMA" },
      { question: VAGUE_QUESTIONS[2]!, answer: "the fast EMA crosses below the slow EMA" },
    ]);
    expect(refined).toContain("Buy when it goes up");
    expect(refined).toContain("- Indicator: EMA crossover");
    expect(refined).toContain("- Entry trigger: the fast EMA crosses above the slow EMA");
    expect(refined).toContain("- Exit trigger: the fast EMA crosses below the slow EMA");
  });

  it("returns the trimmed original when there are no answers", () => {
    expect(composeRefinedPrompt("  Buy BTC.  ", [])).toBe("Buy BTC.");
  });
});

describe("clarification → regeneration (end to end)", () => {
  const provider = new TemplateProvider();
  const market = { venue: "indodax", symbol: "BTC/IDR", timeframe: "1h" } as const;

  it.each([
    { indicator: "EMA crossover", entry: "the fast EMA crosses above the slow EMA", exit: "the fast EMA crosses below the slow EMA", expectType: "ema" },
    { indicator: "SMA crossover", entry: "the fast SMA crosses above the slow SMA", exit: "the fast SMA crosses below the slow SMA", expectType: "sma" },
    { indicator: "RSI mean reversion", entry: "RSI(14) crosses above 30", exit: "RSI(14) rises above 70", expectType: "rsi" },
    { indicator: "Bollinger bands", entry: "close crosses back above the lower Bollinger band", exit: "close crosses above the upper Bollinger band", expectType: "bollinger" },
  ])("turns answers for $indicator into a valid spec", async ({ indicator, entry, exit, expectType }) => {
    const vague = "Buy when it goes up and sell when it goes down.";
    const first = await provider.generate({ prompt: vague, market });
    expect(first.status).toBe("needs_clarification");

    const refined = composeRefinedPrompt(vague, [
      { question: VAGUE_QUESTIONS[0]!, answer: indicator },
      { question: VAGUE_QUESTIONS[1]!, answer: entry },
      { question: VAGUE_QUESTIONS[2]!, answer: exit },
    ]);
    const second = await provider.generate({ prompt: refined, market });

    expect(second.status).toBe("ok");
    const parsed = parseStrategySpec(second.spec);
    expect(parsed.ok).toBe(true);
    expect(second.spec?.indicators.some((item) => item.type === expectType)).toBe(true);
  });
});

describe("exitChoices", () => {
  it("offers band exits for Bollinger", () => {
    expect(exitChoices("bollinger").some((choice) => /upper band/.test(choice.label))).toBe(true);
  });
});

describe("classifyQuestion (dynamic LLM questions)", () => {
  it("classifies the common phrasings an LLM produces", () => {
    expect(classifyQuestion("What percentage of equity should each position use?")).toBe("risk");
    expect(classifyQuestion("Should the strategy only go long?")).toBe("entry");
    expect(classifyQuestion("Which timeframe should I target?")).toBe("timeframe");
    expect(classifyQuestion("What stop loss should I use?")).toBe("risk");
  });

  it("falls back to unknown for free-form design questions (free text, no options)", () => {
    expect(classifyQuestion("How should the strategy behave in a choppy market?")).toBe("unknown");
  });
});
