# BTC 15M bias + Public Charts schedule — 2026-12-05

## User correction and strategy provenance

- User rejected 1H as the default: BTC bias must follow the taught **15M**
  strategy, allow brush-style annotations, and publish in Public Charts at
  **09:00 and 16:00 Europe/Istanbul** daily.
- Read the existing public strategy/knowledge storage anonymously as an
  authorized configuration investigation, not a real-account test: it contains
  the 0.382 method and explicitly excludes BTC 5M IFVG. Old example prices are
  not current evidence. Canonical v16 remains the strategy authority.
- No invented anchor/pullback criteria: without verified main swing/fib
  anchors, show NEEDS_REVIEW and do not manufacture entry/stop/TP.

## Product changes

- Default bias timeframe is 15M again. Explicit 1H/4H requests remain possible.
- Chat uses closed candles from the chosen timeframe, real price-scale bounds
  and the same model for its caption; generic bias no longer lets an LLM invent
  unrelated targets or profit-taking prices.
- Brush strokes/circles annotate actual observed 15M local MSB candidates:
  known swing time, closed crossing candle and >=60% body condition from v16.
  They remain **candidates**, not confirmed main swings or trade authorizations.
  No arbitrary future arrows or out-of-range projected prices.
- Scheduled posts use the same Worker-safe 15M model/image/caption as chat,
  BTC only by default. Generic `TG_THREAD=434` cannot reroute default bias to
  Website. Automated target is fixed to `@alfatraderspublic` topic **4**.
- `lib/telegram-bias-scheduled.mjs`: dedicated secret-authenticated endpoint.
  Status checks are read-only. Sends are allowed only within the first ten
  minutes of the 09:00/16:00 Istanbul slots.
- Each date/slot/BTC message has a unique durable claim before sending. Repeats
  skip the claimed slot; failed/ambiguous sends are not automatically reposted.
  This prevents duplicate posts, but a failure can require manual recovery.
- `cron/bias`: production Cloudflare cron at `0 6 * * *`, `0 13 * * *` UTC,
  independently of an open desktop app. The older GitHub workflow is manual
  only to avoid conflicting schedules.
- Optional OpenCode automation uses the same private endpoint as a backup.
  Its local secret is Windows-DPAPI encrypted; credentials never appear in job
  arguments, logs, source code or the report. The slot claim deduplicates both.

## Verification and release discipline

- Focused regressions first reproduced old default timeframe, missing brush
  metadata and old 10:00 scheduling.
- Focused bias, compact, daily and private scheduler suites passed **38/38**;
  final scheduler assertions additionally cover 16:00, invalid Unicode secret,
  closed time window and database failure before any send.
- Synthetic tests only: no real accounts/orders, production writes or Telegram
  messages. No broad/nightly QA loop.
- Production release/configuration actions are separate from tests and are
  explicitly requested by the user. No manual test broadcast is authorized.
- GitHub operational inspection: no active bias workflow/secrets/variables in
  the default repository deployment; production scheduling must be activated,
  not merely committed on a side branch.
- Existing portfolio Website notifications, working mentor photo proxy,
  magazine and chart website UI remain unchanged.
- Pages target: `alfa-traders`, Production/main, https://alfa-trader.com.
- Pages rollback baseline: `e1ec934` / `8e441fd9`.
- New cron Worker target: `alfa-bias-daily` (verified absent before creation).
  Rollback also requires clearing its triggers and removing the backup job.
- Global readiness remains **BLOCKED / NO-GO**.

## Activated release

- Bias product commit `4b0054f` was deployed to
  https://982297d4.alfa-traders.pages.dev, Production/main.
- User then authorized disabling automatic member bans. Current Pages product
  `65027de` / https://007a7e24.alfa-traders.pages.dev retains the bias changes
  and the no-auto-ban fix. Both commits are pushed to
  `origin/fix/channel-stop-photos-20261204`; no main merge.
- Configured a dedicated production Pages scheduler secret. Operational
  read-only status returned `ready:true`, BTC/15m, `@alfatraderspublic` topic 4,
  `09:00 / 16:00 Europe/Istanbul`. No test broadcast was sent.
- Deployed new Cloudflare Worker `alfa-bias-daily` from the clean
  `no-auto-ban-65027de` archive. Initial version:
  `ceefbd9d-6c90-42d2-a846-3b274dd1a806`; its secret binding was configured
  immediately afterwards. Wrangler confirmed triggers `0 6 * * *` and
  `0 13 * * *` UTC.
- Deployment listing subsequently confirmed active secret-bound Worker version
  `55052f2c-c72c-44b8-892b-f62ca6d61ef2` at 100% traffic.
- Created active backup automation `aut_2473b01eb001oUUqfobbDqj08f`,
  cron `0 9,16 * * *`, timezone `Europe/Istanbul`. It invokes the immutable
  archived script and reads only the DPAPI-encrypted local secret.
- First next backup trigger: **2026-12-06 09:00 +03:00**.
  Cloudflare is the independent primary; the desktop host is not required for
  the primary cron. Shared slot claims prevent duplicate Telegram sends.
- Future automatic Telegram delivery has not yet occurred/been verified.
  A failed/ambiguous claimed slot requires manual review, not blind retries.
- To roll back scheduling: clear `alfa-bias-daily` cron triggers and delete/
  pause the above backup automation. This new Worker has no prior production
  deployment to roll back to. Keep Pages `007a7e24` in place to retain the
  approved no-auto-ban fix; reverting to an older full-site release would
  re-enable the rejected membership policy.
