# Portfolio reopen: silent wait report

User clarified that **Pozisyonu geri aç** was confirmed, then no result was visible.
This is not a new-position/limit-order report.

- Surface: shared Alfa Portfolio on desktop/phone.
- Confirmed client defect: reopen had neither an operation deadline nor adjacent
  progress/error feedback. A stalled authenticated fetch could keep `ap2Restoring`
  active indefinitely; a rejection was only shown away from the clicked row.
- The exact live server/auth failure is **not yet established**. A single public,
  read-only check returned 200 and showed the intended sale still present,
  restored position absent and unchanged revision. No live writes were attempted.
- Fix: row-level progress, disabled busy button, 25-second deadline covering
  POST/body/reload, abort propagation to the reload and late-result guard.
  Timeout marks the result unverified and blocks further edits until a deliberate
  server reload, rather than claiming rollback or repeating the write.
  Selected server reasons are visible inline. Missing SQL RPC has a specific
  `portfolio_reopen_unavailable` response; no raw-write fallback was added.
- Files: `index.html`, `lib/portfolio.mjs`.
- No additional SQL migration, credential, real-account use or portfolio mutation.
- Regression first: `tests/portfolio-reopen-request.test.mjs` failed for absent
  progress/deadline and missing visible rejection before the product change.
  Tests use fake timers and synthetic state; browser requests are fully mocked.
- Verification: full units **1377/1377 PASS**;
  `portfolio-reopen.browser.mjs` PASS (fake-clock stalled request, inline rejection,
  successful reopen, stop persistence, 390/768/1440);
  `portfolio-safety.browser.mjs` PASS; isolated PGlite RPC integration PASS.
- A separate failing-first regression covers an acknowledged write followed by
  a failed reload: the UI must stop showing busy and explicitly require checking
  the server state instead of claiming success or inviting a repeated write.
- Additional tests: `tests/portfolio-safety.test.mjs` covers missing RPC;
  `tests/browser/portfolio-reopen.browser.mjs` retains the existing success checks.
- Publication must use the coordinated combined release, not overwrite chart work.
  This change improves the observed silent wait; it does not assert that the
  actual production reversal has succeeded. Inspect the new inline result after
  release before performing any further manual correction.
- Global release-readiness remains **BLOCKED / NO-GO**.
