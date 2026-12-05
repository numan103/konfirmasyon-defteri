# Bias visual correction — awaiting user review

Superseded before release: user explicitly rejected the 1H default, requested
the taught BTC 15M strategy with evidence-bound brush marks, and then said
`devam`. See `docs/telegram-bias-15m-schedule-20261205.md` for the final contract.

## Finding

The user rejected the live Worker chart: hypothetical paths projected from
roughly 45k to 32k/58k, with oversized display padding and mismatched 15M/HTF
semantics. The accompanying LLM answer introduced an unsupported profit target
and did not match the graphic. Earlier PNG-validity tests did not establish
that the chart was useful or consistent.

## New chat-only contract

- Bias defaults to a **1H** chart. Explicit `15m`, `1h`, `4h` uses that
  timeframe's closed candles, source, freshness rule and EMA.
- `view: compact` limits plotted history and viewport to actual data with small
  padding. No future forecast area, arrows, circles or invented target paths.
- Plot closed candles, selected-timeframe EMA50, actual price reference and the
  latest closed candle's observed high/low. These bounds are explicitly **not**
  confirmed support/resistance, protected swings or HTF zones.
- HTF 1H/4H trend context is labelled separately from the chart timeframe; it
  never authorizes a 15M trade entry.
- Plain bias/chart captions are deterministic, based on the same model and
  timeframe as the image. They do not ask an LLM to invent future price ranges,
  profit-taking targets or trades. Requested OI/CVD metrics may be appended
  from their existing source-backed path.
- Explicit detailed analysis retains existing strategy validation. Existing
  scheduled/native SVG bias rendering is outside this chat-only correction.

## Files

- `lib/telegram-bias-chart.mjs`: timeframe selection, compact model/viewport,
  explicit descriptive caption.
- `lib/telegram-bias-worker-image.mjs`: remove all projected paths and circles;
  use available chart width for actual candles, avoid price label collisions.
- `lib/telegram-qa.mjs`: route plain bias/chart to a shared model caption.
- `tests/telegram-bias-compact.test.mjs`: new regression contracts.
- Existing `tests/telegram-bias-chart.test.mjs` e2e checks revised deliberately:
  user rejected the old LLM-caption/projection contract. They now require no
  LLM caption call, correct timeframe and explicit missing-data behavior.
- `tests/telegram-market-questions.test.mjs`: Worker pixel check now describes
  actual candle colors rather than hypothetical scenario paths.

## Verification and preview

- New regressions first failed on ignored timeframe, padded speculative
  viewport and PNG dependence on hypothetical future inputs.
- Focused compact/bias/metric/daily suites: **40/40 PASS**, no retries.
- Anonymous public OKX 1H/4H candles produced the review PNG/caption:
  `.qa-reports/bias-compact-preview.png`,
  `.qa-reports/bias-compact-preview.txt`.
- Preview is actual public OHLC, not a real account/order fixture; no Telegram
  sends or production writes. Its timestamp is shown in the preview.
- Copied the PNG to the active session workspace's ignored
  `.qa-reports/telegram-bias-review-20261205.png` and opened it for user review.

## Release state

**NOT DEPLOYED.** The user was told the rejected visual will not be replaced
with another unreviewed design. Await visual approval/direction.
Current production remains `e1ec934` / `8e441fd9`.
No full QA loop, portfolio/photo changes or magazine edits.
Global readiness remains **BLOCKED / NO-GO**.
