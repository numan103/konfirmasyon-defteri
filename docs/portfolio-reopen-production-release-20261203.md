# Portfolio reopen wait hotfix — 2026-12-03

- User requested continuing the pending correction/publication.
- Target: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- Source: `11caf1dc9f03d5ccf1d5f6d9539075e8fd208305`.
- Deployment: `437ac9f1-b3ff-41c0-8677-996c66c2c46e`.
- Immutable URL: https://437ac9f1.alfa-traders.pages.dev.
- Rollback: `72d8013c-e5f1-4881-9e2b-570d6b8bf514`, source `4361fc1`,
  https://72d8013c.alfa-traders.pages.dev.

## Scope

Only the tested portfolio wait correction and prior education/portfolio source
were published. Confirmed production source `4361fc1` is an ancestor of this
source. No chart product files differ between them; pending chart integration
was not published. Source exported with `git archive` into
`C:/Users/Pc/AppData/Local/Temp/opencode/portfolio-reopen-11caf1d`.
Existing untracked `.session-claim` / `artifacts/` were excluded and untouched.

Product files: `index.html`, `lib/portfolio.mjs`. Regression files and detailed
behavior are listed in `docs/portfolio-reopen-wait-20261202.md`.
Shared desktop/phone change provides adjacent progress, a 25-second deadline,
abort propagation, and meaningful server rejection/reload-failure feedback.
Timeout does not establish rollback; users must check server state before retry.

## Verification

- Full units rerun: **1377/1377 PASS**, no retries.
- Local `portfolio-reopen` and `portfolio-safety` browser suites: **PASS**,
  first attempt, mocked APIs only.
- Existing local server on port 4199 was available; attempted second server
  launch failed with EADDRINUSE and was not used as evidence of a new server.
- Live `portfolio-reopen` browser suite: **PASS**, mocked stalled/422/success
  API responses, no real login or portfolio writes.
- Served SHA-256 **3/3 MATCH** against the deployment archive:
  `index.html`, `assets/edu-plans.mjs`, `assets/alfa-charts.mjs`.
- Pages deployment listing confirmed Production/main/source `11caf1d`.
- No production smoke wrapper, real account use, DB mutation, push, main merge,
  or staging deployment.

## Remaining risks / coordination

Exact production auth/server cause and a successful real reversal remain
unverified. This release makes the previously silent outcome visible and bounded;
it does not claim the historical sale has been reversed.

Combined chart integration at `c5a466b` was held: its full nightly
`.qa-reports/all-20261202-150203/summary.json` reports **59 PASS / 4 FAIL**,
all one attempt (desk-pane-density, replay, replay-controls, replay-stepping
timeouts). Final-scope portfolio tests passed independently.
The chart session was notified to investigate; this hotfix does not overwrite
any chart deployment because production was rechecked before publication.
Future combined release rollback must now be **437ac9f1**, not 72d8013c.
Global release-readiness stays **BLOCKED / NO-GO**; Auth/cloud caveats remain.
