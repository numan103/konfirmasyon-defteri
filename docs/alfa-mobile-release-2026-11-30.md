# Mobile controls / watchlist production release — 2026-11-30

- Authorization: user explicitly requested production publication after local QA.
- Target: Cloudflare Pages **alfa-traders / main**, **https://alfa-trader.com**.
- Deployed source commit: **548a73dffaaf24f41fdfc251f5d8c4bed0649f8c**.
- Production deployment: **0fb9f1d1-e8c1-41e3-8675-c46391b4d5e4**.
- Immutable deployment URL: https://0fb9f1d1.alfa-traders.pages.dev
- Previous production / rollback: **37c4b830-9c60-49be-8738-797a1003435b**, source **a850351**.
- Rollback URL: https://37c4b830.alfa-traders.pages.dev

## Scope and isolation

Published the exact tested commit from an isolated `git archive` export. Untracked `artifacts/`, QA reports, local configuration/credentials and other sessions' uncommitted files were not included. No staging deployment, database migration, production account/order mutation, Telegram send, git push or merge.

The broad release-readiness gate remains **BLOCKED / NO-GO**; this explicitly authorized release does not change it.

## Verification

- Before publication: full local nightly **50/50 PASS, zero retries**, including **1330/1330 unit tests**; report `.qa-reports/all-20261130-182043/`.
- Pages deployment listing confirms **Production / main / 548a73d**.
- On `https://alfa-trader.com`, HTTP 200 and exact SHA-256 matches to the exported artifact for:
  - `assets/alfa-charts.mjs?v=119`
  - `assets/alfa-charts-mobile.mjs?v=1`
  - `assets/alfa-charts-mobile.css?v=1`
  - `assets/alfa-charts-data.mjs?v=16`
  - `assets/alfa-watchlist.mjs?v=18`
- Live HTML serves the new mobile stylesheet/module versions and watchlist-arrow control.
- `node tests/browser/alfa-mobile-controls-fixes.browser.mjs --url=https://alfa-trader.com`: **10/10 PASS**. This test loads the deployed assets but mocks all market/API traffic, blocks service workers and uses anonymous local browser storage only. It is not verification of live market-feed freshness or a real user's account. The separate production-smoke wrapper was not run.

## Remaining limitation

Matching broker spot-gold OHLC history is unavailable in the configured adapters. Affected symbols display explicitly labelled source quotes, not substituted COMEX futures or fabricated candles. No fixed $20 correction was applied. Shared quote-data changes affect both mobile and desktop; mobile control styling excludes embedded desktop panes.
