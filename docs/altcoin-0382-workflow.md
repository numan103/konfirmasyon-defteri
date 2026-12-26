# OKX 0.382 altcoin workflow

The live, agent-run operations follow `.qa-reports/altcoin-operating-rules.md` in the
existing `other-tasks` workspace. No autonomous exchange orders or production
deployment are part of this workflow.

- Scan the BTC-excluded `.qa-reports/okwatch.mjs` universe hourly, 24/7, with
  fresh closed OKX 4H/1H/15M candles. Require HTF position, consolidation,
  liquidity sweep, and 15M break/mitigation. FVG/MSB alone is not a signal;
  OI/CVD is excluded.
- Entry: 0.382 retracement; stop: 0.805; target: sensible first/second
  objective at 2–3R. Entry must still be unvisited. Review the chart manually
  before any send.
- New ideas go only through `scripts/altcoin-send-reviewed.ps1`, which checks
  fresh candles, levels, current price, authorized bot/topic, and a local
  atomic send reservation. `lib/altcoin-delivery-policy.mjs` allows at most
  two attempted ideas per Istanbul calendar day, six hours apart; the same
  symbol cools down for 48 hours. An ambiguous send consumes its reservation.
- The original message is tracked by its confirmed Telegram message ID in
  `.qa-reports/altcoin-reservations/`. A confirmed entry followed by the first
  confirmed stop or target receives one visual reply via
  `scripts/altcoin-send-result-reviewed.ps1`. The sender rechecks continuous
  OKX closed 15M history and refines same-bar ambiguity using 1M candles;
  unresolved outcomes are not published.
- A Sunday 21:00 Istanbul automation produces before/after and total realized
  R for user review; public weekly recap still requires explicit approval.
- Historical ideas posted before this guarded sender (for example #2916,
  #2922, #2929) are not silently imported as new receipts: their intrabar
  entry state and original-message record must be audited separately.
- An older BTC-specific automation is separate. The superseded fixed-hour
  altcoin automation is paused.

Scheduled automations run in the existing OpenCode session (not in a deployed
server). They depend on that session and its workspace being available. If
the app/session is unavailable, missed scans do not become fabricated signals.
Local reservation files protect against repeated sends in this workflow; they
are not a global transaction with every other possible Telegram client.
