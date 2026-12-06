-- Advanced backtest analytics (drawdowns, distribution, rolling Sharpe,
-- Monte Carlo, cost impact, validity, monthly risk-return). Stored as a
-- dedicated jsonb column so the existing summary_json stays backward-compatible.
ALTER TABLE backtest_results ADD COLUMN IF NOT EXISTS analytics_json jsonb;
