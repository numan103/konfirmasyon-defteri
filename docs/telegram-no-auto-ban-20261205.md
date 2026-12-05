# Disable automatic member bans — 2026-12-05

- User reported that a personally known new member was removed, then explicitly
  approved disabling automatic removal and keeping admin-only review notices.
- Root cause: `handleChatMember` automatically called `banMentorshipMember`
  whenever the joining member lacked a `verified` onboarding record.
- `lib/telegram-onboarding.mjs`: unknown/pending joins now only notify the
  configured admin. No ban/restriction API call, no revoked marker and no
  automatic website/premium approval. Existing explicit admin decisions and
  already-verified membership bookkeeping are unchanged.
- `tests/telegram-onboarding.test.mjs`: updated the old auto-ban contract
  deliberately under the user's revised policy; added missing-record coverage.
  Both regressions failed before the fix; focused suite **23/23 PASS**.
- Synthetic users/network only; no real member ban/unban or database mutation
  during tests. No general/nightly QA run.
- Existing bans are **not** automatically undone. The affected member must be
  unbanned by an authorized admin separately; identity was not inferred from
  the display name in the screenshot.
- Production target: `alfa-traders`, main, https://alfa-trader.com.
- Pre-change release: `4b0054f` / https://982297d4.alfa-traders.pages.dev.
- Global readiness remains **BLOCKED / NO-GO**.

Published product `65027de`, Production/main (`alfa-traders`):
https://007a7e24.alfa-traders.pages.dev. Pushed to
`origin/fix/channel-stop-photos-20261204`; no main merge or real-account test.
Do not use a full-site pre-`65027de` rollback without preserving this fix.
