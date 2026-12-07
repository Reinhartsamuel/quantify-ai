"use client";

import { ChevronDown, Loader2, PenLine, Sparkles, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  allAnswered,
  type ClarifyChoice,
  choicesFor,
  classifyQuestion,
  composeRefinedPrompt,
  indicatorKindOf,
} from "@/lib/clarify";

export type ClarificationPanelProps = {
  questions: string[];
  prompt: string;
  pending: boolean;
  /** Fired with the refined prompt (and a timeframe override, if the user picked one). */
  onRefine: (refined: string, timeframe?: "1h" | "4h") => void;
};

/**
 * Turns the generator's free-text clarification questions into a guided,
 * clickable form. Every question gets option chips (adapting to earlier
 * answers) plus an "Other…" free-text escape hatch; once every question is
 * answered the composed prompt is regenerated in one click.
 *
 * State is keyed off the question set by the parent, so a fresh generation pass
 * starts clean.
 */
export function ClarificationPanel({ questions, prompt, pending, onRefine }: ClarificationPanelProps) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [customOpen, setCustomOpen] = useState<Record<number, boolean>>({});
  const [showPreview, setShowPreview] = useState(false);

  const indicator = indicatorKindOf(
    answers[questions.findIndex((question) => classifyQuestion(question) === "indicator")],
  );

  const choices = useMemo(
    () => questions.map((question) => choicesFor(question, { indicator })),
    [questions, indicator],
  );

  const ready = allAnswered(questions, answers);
  const refined = useMemo(
    () =>
      composeRefinedPrompt(
        prompt,
        questions.map((question, index) => ({ question, answer: answers[index] ?? "" })),
      ),
    [prompt, questions, answers],
  );

  function pick(index: number, choice: ClarifyChoice) {
    setAnswers((previous) => ({ ...previous, [index]: choice.value }));
    setCustomOpen((previous) => ({ ...previous, [index]: false }));
  }

  function submit() {
    const timeframeIndex = questions.findIndex(
      (question) => classifyQuestion(question) === "timeframe",
    );
    const timeframe = answers[timeframeIndex];
    onRefine(refined, timeframe === "1h" || timeframe === "4h" ? timeframe : undefined);
  }

  return (
    <section className="clarify" aria-labelledby="clarify-title">
      <div className="clarify-head">
        <span className="clarify-badge">
          <Sparkles size={12} aria-hidden />
          Quick questions
        </span>
        <h2 id="clarify-title" className="clarify-title">
          The AI needs a little more detail
        </h2>
        <p className="clarify-sub">
          Pick the closest option for each question — or write your own. Your answers are folded
          into the prompt and the strategy is regenerated. Nothing runs until you confirm it.
        </p>
      </div>

      <ol className="clarify-list">
        {questions.map((question, index) => {
          const options = choices[index] ?? [];
          const value = answers[index] ?? "";
          const optionValues = new Set(options.map((choice) => choice.value));
          const otherOpen = customOpen[index] ?? false;
          const usingOther = otherOpen || (value !== "" && !optionValues.has(value));
          return (
            <li key={question} className="clarify-q">
              <div className="clarify-q-head">
                <span className="clarify-q-num" aria-hidden>
                  {index + 1}
                </span>
                <p className="clarify-q-text">{question}</p>
              </div>
              <div className="choice-grid" role="group" aria-label={question}>
                {options.map((choice) => {
                  const selected = !otherOpen && value === choice.value;
                  return (
                    <button
                      key={choice.value}
                      type="button"
                      className={`choice${selected ? " active" : ""}`}
                      aria-pressed={selected}
                      onClick={() => pick(index, choice)}
                    >
                      {choice.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className={`choice choice-other${usingOther ? " active" : ""}`}
                  aria-pressed={usingOther}
                  aria-expanded={otherOpen}
                  onClick={() =>
                    setCustomOpen((previous) => ({ ...previous, [index]: !previous[index] }))
                  }
                >
                  <PenLine size={12} aria-hidden />
                  Other…
                </button>
              </div>
              {otherOpen ? (
                <input
                  className="input clarify-custom"
                  aria-label={`Your answer: ${question}`}
                  value={value}
                  maxLength={200}
                  placeholder="Type your answer…"
                  onChange={(event) =>
                    setAnswers((previous) => ({ ...previous, [index]: event.target.value }))
                  }
                />
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="clarify-foot">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-expanded={showPreview}
          onClick={() => setShowPreview((value) => !value)}
        >
          <ChevronDown size={13} className={showPreview ? "rot" : undefined} aria-hidden />
          {showPreview ? "Hide refined prompt" : "Preview refined prompt"}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!ready || pending}
          onClick={submit}
        >
          {pending ? (
            <Loader2 size={15} className="spin" aria-hidden />
          ) : (
            <Wand2 size={15} aria-hidden />
          )}
          {pending ? "Generating…" : "Generate with these answers"}
        </button>
      </div>
      {showPreview ? <pre className="clarify-preview mono tiny">{refined}</pre> : null}
      {ready ? null : (
        <p className="tiny faint clarify-hint">
          Answer every question to continue — or edit the prompt above.
        </p>
      )}
    </section>
  );
}
