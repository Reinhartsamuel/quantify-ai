"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "@/components/session";
import "./landing.css";

const MARKETS = [
  "BTC/IDR · 1h",
  "ETH/IDR · 1h",
  "EMA crossover",
  "4h candles",
  "RSI mean reversion",
  "Bollinger band reversion",
  "BTC/IDR · 4h",
  "Fees + slippage included",
  "ETH/IDR · 4h",
  "Indodax historical data",
];

const CAPABILITIES = [
  {
    title: "Text to strategy",
    body: "Describe your idea in plain language. Quantify turns it into a structured strategy you can review before anything runs.",
    img: "/landing/studio-prompt.png",
    alt: "The strategy studio prompt box with the BTC/IDR and 1h chips and a Generate button",
  },
  {
    title: "Rules with receipts",
    body: "The AI proposes rules and marks every assumption. You see the entry, the exit and the reasoning — nothing runs until you confirm.",
    img: "/landing/backtest-summary.png",
    alt: "A completed backtest header with strategy rules and assumptions",
  },
  {
    title: "Backtests with costs included",
    body: "Every run prices fees and slippage on real historical candles, and reports equity, drawdown, profit factor and every trade.",
    img: "/landing/chart-price.png",
    alt: "Price and trade markers chart from a completed BTC/IDR backtest",
  },
];

const TEMPLATES = [
  {
    name: "EMA crossover",
    tag: "Trend following · BTC/IDR · 1h",
    body: "Trend following, crossover signals, and why lagging indicators can whipsaw.",
    metrics: null,
  },
  {
    name: "RSI mean reversion",
    tag: "Mean reversion · BTC/IDR · 1h",
    body: "Mean reversion, oscillator thresholds, and buying weakness versus buying strength.",
    metrics: [
      { label: "Total return", value: "+2.82%", cls: "lp-pos" },
      { label: "Win rate", value: "60.9%", cls: "" },
      { label: "Profit factor", value: "1.07", cls: "" },
      { label: "Max drawdown", value: "-16.7%", cls: "lp-neg" },
    ],
  },
  {
    name: "Bollinger band reversion",
    tag: "Volatility bands · BTC/IDR · 4h",
    body: "Volatility bands, standard deviation, and the difference between a touch and a close.",
    metrics: null,
  },
];

const FAQ = [
  {
    q: "What is Quantify?",
    a: "Quantify is an AI crypto strategy lab. You describe a trading idea in plain language, the studio turns it into structured rules, and you backtest it against historical Indodax data.",
  },
  {
    q: "How does the AI work?",
    a: "The strategy studio parses your description into indicators, entry and exit rules, and parameters, then marks every assumption it had to fill in. You review and edit the rules before running anything.",
  },
  {
    q: "What markets and data are supported?",
    a: "BTC/IDR and ETH/IDR on 1h and 4h candles. The demo runs on a committed workshop snapshot with zero-gap coverage checks and a sha256 data manifest, so every backtest is reproducible.",
  },
  {
    q: "Does Quantify place real trades?",
    a: "No. Quantify is simulation only — there are no live orders and no exchange connections. It prices fees and slippage so results stay honest, but nothing touches a real account.",
  },
  {
    q: "Is Quantify free to use?",
    a: "The public demo ships with a demo account, preloaded strategies and a completed backtest you can open, download as CSV, or share by link. Create your own account to run your own strategies.",
  },
];

const TERMINAL_LINES = [
  { cls: "cmt", text: "# sign in and mint a session" },
  {
    cls: "cmd",
    text: "curl -c jar -X POST https://quantify.tuttilabs.xyz/api/auth/sign-in \\",
  },
  { cls: "", text: "  -H \"Content-Type: application/json\" -d '{…}'" },
  { cls: "cmt", text: "# run a backtest, then read the results" },
  { cls: "cmd", text: 'curl -b jar -X POST …/api/v1/backtests -H "x-csrf-token: …"' },
  { cls: "cmd", text: "curl -b jar …/api/v1/backtests/<id>/equity-curve" },
  { cls: "cmd", text: "curl -b jar …/api/v1/backtests/<id>/trades.csv" },
];

const TERMINAL_TEXT = TERMINAL_LINES.map((l) => l.text).join("\n");

function Marquee() {
  const chips = [...MARKETS.map((m) => ({ m, copy: 0 })), ...MARKETS.map((m) => ({ m, copy: 1 }))];
  return (
    <div className="lp-marquee" aria-hidden="true">
      <div className="lp-marquee-track">
        {chips.map(({ m, copy }) => (
          <span className="lp-chip" key={`${m}-${copy}`}>
            <span className="lp-badge-dot" style={{ background: "var(--accent)" }} />
            {m}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { user, isLoading } = useSession();
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isLoading && user) router.replace("/dashboard");
  }, [isLoading, user, router]);

  async function copyTerminal() {
    try {
      await navigator.clipboard.writeText(TERMINAL_TEXT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable — the text is selectable anyway */
    }
  }

  return (
    <main className="lp">
      <div className="lp-bg" />

      {/* nav */}
      <header className="lp-nav">
        <div className="lp-shell">
          <nav className="lp-glass lp-nav-inner">
            <Link href="/" className="lp-logo">
              <span className="lp-logo-mark">Q</span>
              Quantify
            </Link>
            <span className="lp-nav-spacer" />
            <Link href="/dashboard" className="lp-nav-link">
              Dashboard
            </Link>
            <Link href="/strategies/new" className="lp-nav-link">
              Strategy studio
            </Link>
            <Link href="/sign-in" className="lp-btn">
              Sign in
            </Link>
            <Link href="/sign-up" className="lp-btn lp-btn-primary">
              Start free
            </Link>
          </nav>
        </div>
      </header>

      {/* hero */}
      <section className="lp-shell lp-hero">
        <span className="lp-badge">
          <span className="lp-badge-dot" />
          Public demo open — simulation only
        </span>
        <h1 className="lp-h1">
          Your strategy is <em>one sentence</em> away.
        </h1>
        <p className="lp-sub">
          Quantify turns plain-language trading ideas into reviewable rules and backtests them on
          real historical Indodax candles — fees, slippage and every assumption on the record.
          Nothing runs until you confirm.
        </p>
        <div className="lp-cta-row">
          <Link href="/sign-up" className="lp-btn lp-btn-primary">
            Start first strategy →
          </Link>
          <Link href="/sign-in" className="lp-btn">
            Open the demo
          </Link>
        </div>
        <div className="lp-glass lp-hero-shot">
          {/* biome-ignore lint/performance/noImgElement: static screenshot assets served from /public, exact intrinsic size */}
          <img
            src="/landing/hero-studio.png"
            alt="The Quantify strategy studio: describe a trading idea in plain language, pick a market and timeframe, and generate a reviewable rule set"
            loading="eager"
          />
        </div>
        <Marquee />
      </section>

      {/* capabilities */}
      <section className="lp-shell lp-section">
        <p className="lp-eyebrow">What the studio does</p>
        <h2 className="lp-h2">
          Give your idea the <em>structure</em> a backtest needs
        </h2>
        <p className="lp-lede">
          Three steps between a sentence in your head and a result you can defend: describe it,
          review the rules, backtest it with the costs a real trade would pay.
        </p>
        <div className="lp-cap-grid">
          {CAPABILITIES.map((c) => (
            <article className="lp-glass lp-cap" key={c.title}>
              <h3>{c.title}</h3>
              <p>{c.body}</p>
              <div className="lp-cap-visual">
                {/* biome-ignore lint/performance/noImgElement: static screenshot assets served from /public, exact intrinsic size */}
                <img src={c.img} alt={c.alt} loading="lazy" />
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* templates */}
      <section className="lp-shell lp-section">
        <p className="lp-eyebrow">Starter templates</p>
        <h2 className="lp-h2">
          Don’t have a strategy? <em>Start</em> from a template.
        </h2>
        <p className="lp-lede">
          Every template is editable and comes with a worked example you can read before you run it.
          The featured backtest below is real: BTC/IDR, 1h candles, Jan–Jul 2025, 20 bps fees and 5
          bps slippage on every trade.
        </p>
        <div className="lp-templates">
          {TEMPLATES.map((t) => (
            <article className="lp-glass lp-tpl" key={t.name}>
              <div>
                <p className="lp-tpl-tag">
                  <b>{t.tag.split("·")[0]}</b> · {t.tag.split("·").slice(1).join("·").trim()}
                </p>
                <h3>{t.name}</h3>
                <p>{t.body}</p>
              </div>
              {t.metrics ? (
                <div className="lp-tpl-metrics">
                  {t.metrics.map((m) => (
                    <div className="lp-tpl-metric" key={m.label}>
                      <span>{m.label}</span>
                      <b className={m.cls}>{m.value}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="lp-tpl-tag">Runs on the workshop snapshot when you launch it.</p>
              )}
              <Link href="/sign-up" className="lp-btn lp-btn-primary">
                Use template →
              </Link>
            </article>
          ))}
        </div>
        <p className="lp-disclaimer">
          Backtests aren’t guarantees. Quantify is AI and can make mistakes — review the rules
          before trusting a result. Simulation only, no live orders.
        </p>
      </section>

      {/* API / terminal */}
      <section className="lp-shell lp-section">
        <div className="lp-api">
          <div>
            <p className="lp-eyebrow">For the terminal-minded</p>
            <h2 className="lp-h2">
              Run backtests from <em>any</em> client you already use
            </h2>
            <p className="lp-lede">
              The whole lab sits behind a plain HTTP API: mint a session, post a strategy, poll the
              job, and pull equity curves, trade tables and CSVs. Share tokens make any result
              publicly viewable without an account.
            </p>
            <div className="lp-cta-row" style={{ justifyContent: "flex-start" }}>
              <Link href="/sign-up" className="lp-btn lp-btn-primary">
                Get a session →
              </Link>
            </div>
          </div>
          <div className="lp-glass lp-terminal">
            <div className="lp-terminal-bar">
              <span className="lp-terminal-dot" />
              <span className="lp-terminal-dot" />
              <span className="lp-terminal-dot" />
              <span>quantify — https</span>
              <button type="button" className="lp-copy-btn" onClick={copyTerminal}>
                {copied ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <pre>
              {TERMINAL_LINES.map((l) => (
                <div key={l.text}>
                  <span className={l.cls}>{l.text}</span>
                  {"\n"}
                </div>
              ))}
            </pre>
          </div>
        </div>
      </section>

      {/* faq */}
      <section className="lp-shell lp-section">
        <div className="lp-faq">
          <p className="lp-eyebrow">FAQ</p>
          <h2 className="lp-h2">Frequently asked questions</h2>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p className="lp-faq-a">{f.a}</p>
            </details>
          ))}
          <details>
            <summary>Something we missed?</summary>
            <p className="lp-faq-a">
              The demo account is preloaded — sign in, open the completed RSI mean reversion
              backtest, and see exactly what a run produces before you write a single rule.
            </p>
          </details>
        </div>
      </section>

      {/* final cta */}
      <section className="lp-shell lp-final">
        <h2 className="lp-h2">
          Your strategy is <em>one sentence</em> away.
        </h2>
        <p className="lp-lede" style={{ margin: "0 auto" }}>
          Describe your idea, review the rules, and run the backtest.
        </p>
        <div className="lp-cta-row">
          <Link href="/sign-up" className="lp-btn lp-btn-primary">
            Start free
          </Link>
          <Link href="/sign-in" className="lp-btn">
            Open the demo
          </Link>
        </div>
      </section>

      <footer className="lp-shell">
        <div className="lp-footer">
          <span className="lp-logo" style={{ fontSize: 14 }}>
            <span className="lp-logo-mark" style={{ width: 22, height: 22, fontSize: 14 }}>
              Q
            </span>
            Quantify
          </span>
          <span>AI trading strategy lab. Simulation only — no live orders.</span>
          <div className="lp-footer-links">
            <Link href="/sign-in">Sign in</Link>
            <Link href="/sign-up">Start free</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
