# Alfa Portföy Telegram QA: bias graphics and metric questions

## Scope

- User confirmed `@alfaportfoy_bot`: bias should include a chart, and concrete
  OI/CVD/data questions should answer from connected sources rather than a
  model saying it does not know.
- Do not change the now-working mentor ingestion/photo proxy, portfolio
  notifications, magazine or chart website UI.

## Findings and changes

- `lib/telegram-bias-chart.mjs`: chart intent previously required an explicit
  graphic word. Bias/biasın now opts into charts by default; explicit
  grafiksiz/görselsiz/sadece yazı still suppresses them. Ordinary opinion
  questions remain text-only unless graphics are requested.
- `lib/telegram-qa.mjs`: removed a variable dynamic import of a native
  filesystem/resvg Node renderer from the Cloudflare request path. Statically
  import `lib/telegram-bias-worker-image.mjs`, which uses actual validated OHLC
  and the existing scenario model/geometry with the Worker-safe PNG backend.
- `lib/coinalyze-worker-image.mjs`: expose a small canvas wrapper over existing
  bitmap/font/PNG primitives. Existing Coinalyze chart output is unchanged.
- The new bias renderer draws closed candles, EMA, source/time labels, actual
  reference prices, volume and two explicitly hypothetical scenario paths.
  No model inputs, execution rules or approved trade plans change.
- `lib/telegram-market-questions.mjs`: deterministic OI/CVD/long-short/orderbook
  answers with real values, source scope and timestamp. Missing/stale/null data
  never becomes zero. Do not relabel BTC data as ETH/gold/altcoin metrics.
- Funding/liquidations have no connected live source in this bot's current
  data collector: explain that honestly rather than hallucinating figures from
  learned historical notes. Definitions still use the normal knowledge path.
- Concrete metric-only questions bypass the LLM and unnecessary candle
  analysis. Mixed bias/strategy questions retain the validated analysis path
  and its knowledge/strategy notes.
- Cache concurrent market-data collection in flight; retry failed provider
  snapshots after one minute rather than caching missing data for ten minutes.
  Successful snapshots retain the existing ten-minute cache. Add provider
  failure/time context to general analysis prompts and update `/help`.

## Verification

- Bias-intent and static Worker-renderer regressions failed before the fix.
- Focused suites: `telegram-bias-chart`, `telegram-market-questions`,
  `coinalyze-image-worker`, `trade-plan`, `telegram-duyuru-silence`:
  **55/55 PASS** on the final product code.
- PNG contract checks: real PNG signature/dimensions, IDAT decompression,
  deterministic output, text painted without system fonts, both scenario
  colors and original model unchanged.
- Telegram synthetic delivery tests verify photo/caption/topic behavior and
  text fallback on send failure; e2e QA verifies automatic bias PNG and no LLM
  request for concrete metrics whose provider is unavailable.
- No real accounts, production writes, credentials or real Telegram sends
  used in tests. No general/nightly browser loop.

## Release

- Intended target: `alfa-traders`, Production/main, https://alfa-trader.com.
- Prior verified working photo release / rollback:
  `adfadcf9-b5a0-484e-ac6b-2061c8354939`, source `77a79fb`.
- Live bot questions and actual provider configuration are not exercised by
  synthetic tests; do not claim live data availability without a real query.
- Global release-readiness gate remains **BLOCKED / NO-GO**.

## Published

- Product source `e1ec934`, pushed to
  `origin/fix/channel-stop-photos-20261204`; no main merge.
- Deployed clean archive
  `C:/Users/Pc/AppData/Local/Temp/opencode/telegram-qa-e1ec934`.
- Wrangler successfully compiled the Worker and published Production/main:
  https://8e441fd9.alfa-traders.pages.dev, serving https://alfa-trader.com.
- Rollback remains `adfadcf9-b5a0-484e-ac6b-2061c8354939` / `77a79fb`.
- No real Telegram test message was sent; user's next bot query is the live
  validation. Synthetic checks do not prove actual provider credentials.
