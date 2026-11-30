# Alfa Charts web/mobile koordinasyon notu

## Kural

Web ve mobil ajanlar aynı dosyayı aynı anda düzenlemeyecek. Her değişiklik
önce isolated worktree'de yapılır; ortak `index.html`, `lib/*`, `api/*`
ve `assets/*` değişiklikleri nightly koşusuyla doğrulanır.

## Son web tarafında dokunulan ortak dosyalar

- `index.html`
- `api/edu-shared.mjs`
- `lib/podcast.mjs`, `lib/podcast-initial.mjs`, `lib/youtube-latest.mjs`
- `lib/magazine-ingest.mjs`, `lib/market-news.mjs`
- `assets/alfa-podcast.mjs`, `assets/member-video.mjs`
- `assets/content-badges.mjs`, `assets/content-freshness.mjs`
- `functions/api/ai.js`

## Mobil ajan kontrol listesi

- `git fetch origin`
- `git log --oneline --decorate -5 origin/main`
- `node --test tests/*.test.mjs`
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-mobile.ps1 -Url http://127.0.0.1:8787 -Unit`
- Aynı dosyayı düzenliyorsa önce bu worktree'deki son commit'leri merge edip
  çakışmayı çöz; çakışmayan değişiklikleri sessizce ezme.
- Paylaşılan kod değiştiyse nightly `-MaxAttempts 1` koşusu zorunlu.

## Son doğrulama

- Web QA: 1319/1319 unit PASS; `alfa-dergi`, `podcast`, `member-media`,
  `content-badges` browser suites PASS.
- Nightly: 49/49 PASS, fail=0, retried=0.
  `.qa-reports/all-20261130-011937`.
- Production: `alfa-traders` / `main` / `https://alfa-trader.com`.
  Son commit `a85035135f5ff911efe19dd5ab797981f08bbc9c`.
  Deployment `37c4b830-9c60-49be-8738-797a1003435b`.
  Rollback `bd80500f-8cb7-42eb-99d3-fc72b743321c`.
- Release gate: `BLOCKED / NO-GO`.
- Production smoke çalıştırılmadı.
