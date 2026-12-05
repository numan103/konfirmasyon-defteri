# Restore the previous brush language and simplify bias copy

## User request and evidence

- User asked to learn from the former bot drawings instead of asking for a new
  example. Git history identifies `e0c598a` ("smooth solid scenario brushes")
  and the original SVG renderer: Inter font, landscape 1600x1000, continuous
  round-capped Bezier strokes and irregular hand-circle paths.
- The Worker raster port replaced these with bitmap type and segmented/simple
  strokes. This was a real visual regression, not something PNG-signature
  tests could detect.

## Changes

- `lib/telegram-bias-brush-svg.mjs`: reuse the old SVG/brush visual language
  with observed 15M local annotations. Do not restore rejected far-away
  projections, fabricated targets or enlarged future-price space.
- `lib/telegram-bias-wasm.mjs`, dependency `@resvg/resvg-wasm`:
  render the SVG using the original embedded Inter font in Cloudflare without
  a native Node module or temporary font files. The known WOFF-to-SFNT
  conversion runs in memory.
- `functions/api/ai.js`: statically bundle the WASM module but initialize it
  only for Telegram webhook and scheduled bias requests. Other image/auth
  routes retain their binary handling and do not execute renderer setup.
- `lib/telegram-bias-worker-image.mjs`: prefer the high-quality renderer;
  retain the existing native-free raster fallback when not initialized.
- `lib/telegram-bias-scheduled.mjs`: read-only protected status reports which
  renderer is ready, permitting a live configuration check without posting.
- `compactBiasReply`: short natural Turkish (view, observable EMA/context,
  entry confirmation status, one warning). No internal state codes, anchor/MSB
  paragraphs or unsupported entry/target numbers.
- Package manifest/lock updated. Existing tests revised deliberately for the
  user's shorter-copy requirement; no safety contract was deleted.

## Verification and limits

- Short-copy regression failed before the change.
- Focused style/model/bot/daily/scheduler/binary-adapter suites:
  **49/49 PASS**, no retries. No broad/nightly QA loop.
- Confirmed real WASM output 1600x1000, continuous cubic brush paths, correct
  font configuration and no forecast paths.
- Functions bundle built successfully and contains a compiled `.wasm` asset.
  Standalone build warns about Node built-ins; production `wrangler.toml`
  already supplies `nodejs_compat`.
- Reviewed a PNG from anonymous public OKX 15M/1H/4H data:
  `.qa-reports/bias-brush-restored.png` / `.txt`. Two observed brush marks.
  No real user accounts/orders, production DB changes or Telegram sends in
  tests/preview. This does not claim reproduction of a person's hand motion;
  it restores the actual older code's style.
- Existing 15M strategy rules, 09:00/16:00 Public Charts schedule, duplicate
  guard, Website portfolio destination and disabled auto-ban remain unchanged.

## Release target

- Cloudflare Pages `alfa-traders`, Production/main, https://alfa-trader.com.
- Rollback baseline: `65027de` / https://007a7e24.alfa-traders.pages.dev.
  This baseline keeps auto-ban disabled and the schedule endpoint intact.
- Global readiness remains **BLOCKED / NO-GO**.
