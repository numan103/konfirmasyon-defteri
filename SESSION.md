# Oturum rehberi — güncel kaynak

> Son güncelleme: 2026-12-07
>
> **Live base:** `e660635` — `docs(release): record two-sided brush deployment and verification`
> **Canlı doğrulama:** `https://alfa-trader.com/` üzerindeki `index.html` blob'u `7ba9836c2e459f023f96e44d801588c6bcef1950`; git'teki `e660635:index.html` ile birebir aynı.
> **Production deployment:** `2b49c401-6073-4af4-941a-6f8ff28785aa`, source `121b669` (`e660635`'in ebeveyni; `index.html` aynı).
> **Cloudflare:** Pages projesi `alfa-traders`, **Git Provider: No**. Git push otomatik deploy etmez; production yalnızca manuel `wrangler pages deploy` ile güncellenir.
> **Yedek:** `C:\Users\Pc\Documents\alfa-trader-backups\2026-12-07\`

## Zorunlu kural

Her oturum **kendi worktree'sinde** çalışır. Eski "üç oturum aynı klasörde" düzeni kapatıldı.
Herhangi bir işe başlamadan önce `AGENTS.md` içindeki **Mandatory start protocol** adımlarını çalıştır.

## main durumu

`main` (`d112af6`) hâlâ eski Vercel dönemi kodunu gösteriyor ve canlı base'i içermiyor. Gerçek fast-forward **henüz uygulanmadı**; prova `rehearsal/main-ff-20261207` üzerinde yapıldı ve temiz geçti. Uygulamak için kullanıcı onayı gerekir:

```powershell
git -C "C:\Users\Pc\Documents\Default Project\repo-konfirmasyon" stash push -u -m "pre-live-sync 2026-12-07"
git -C "C:\Users\Pc\Documents\Default Project\repo-konfirmasyon" merge --ff-only work/other-tasks
```

Bu işlem force push değildir; eski `main` commit'i `refs/backup/20261207/01-...` altında durur.

## Güncel worktree düzeni

| Yüzey | Worktree | Branch | Kapsam |
|---|---|---|---|
| Web | `C:\Users\Pc\Documents\alfa-trader-worktrees\web` | `work/web` | Desktop/tablet: grafik, indicator/pane, workspace, explorer, watchlist, range menüleri |
| Mobil | `C:\Users\Pc\Documents\alfa-trader-worktrees\mobile` | `work/mobile` | Telefon/landscape/touch: FAB, tool sheet, carousel, swipe, PWA/share/alarm |
| Other Tasks | `C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks` | `work/other-tasks` | Coinalyze, schedule, deploy, Telegram/bias, magazine, genel işler ve ortak dosyalar |

Üç branch de aynı base commit'ten türetildi. Hepsinin altında canlı base `e660635` vardır.

- **Canlı eşitlik / prova:** `C:\Users\Pc\.local\share\opencode\worktree\345b6f\alfa-staging` → `staging/live-sync-20261207` @ `e660635`. Burada yalnızca deneme ve `main` fast-forward provası yapılır; feature geliştirilmez.
- **Arşiv (salt-okunur):** `web-controls-sprint`, `charts-site-integration-20261202`, `magazine-*`, `C:\ALFA-CHARTS-MOBILE`, `feature/iphone-mobile-v1`, `feature/alfa-ui-refactor` ve `refs/backup/20261207/*`. Bu dallardan yeni iş başlatılmaz.

## Dosya sahipliği

| Yüzey | Sahip olduğu dosyalar |
|---|---|
| Web | `assets/alfa-charts.css`, `assets/alfa-charts.mjs`, desktop/indicator/workspace/explorer/pane dosyaları, `tests/browser/*web*` |
| Mobil | `assets/alfa-charts-mobile.css`, `assets/alfa-charts-mobile.mjs`, FAB/carousel/touch dosyaları, `tests/*mobile*` |
| Other Tasks | `lib/coinalyze*.mjs`, `cron/coinalyze/*`, `lib/telegram-*`, `lib/mentorship-*`, `wrangler.toml`, deploy/schedule işleri |

Ortak dosyalar: `index.html`, `alfa-charts.html`, `AGENTS.md`, `SESSION.md`, `package.json`, `package-lock.json`, `wrangler.toml`, `.github/workflows/*`, `supabase/site/*`, `docs/alfa-qa-*.md`.

Ortak bir dosyayı değiştirmeden önce worktree kökündeki `.session-claim` dosyasına yüzey adını ve dosya listesini yaz; iş commit edilince sil. Başka bir worktree'de aynı dosya için claim varsa dokunma.

## Test ve production kapısı

```powershell
node --test "tests/*.test.mjs"
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-web.ps1 -Url http://127.0.0.1:8787 -Unit
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-mobile.ps1 -Url http://127.0.0.1:8787 -Unit
```

- **Bilinen baseline (canlı `e660635`):** 1426 test / 1425 pass / 1 fail.
  Tek hata: `tests/mentorship-trades.test.mjs` → "plain chat and images without a leading pair never enter the trade feed" (3 MB fotoğraflı `GOLD short girdim` mesajı trade olarak sayılıyor). Bu hata canlı commit'te de vardır; yeni hata sayılmaz ama ayrı bir düzeltme konusudur.
- Production'a yalnızca kullanıcı açıkça onay verdiğinde çıkılır.
- Deploy öncesi ilgili testler ve QA yüzeyi geçmeli; deploy sonrası canlı `index.html` blob'u deploy edilen commit ile karşılaştırılmalı.
- Deploy raporunda commit, deployment ID ve geri dönüş için önceki deployment ID yazılmalı.
- `git push --force`, branch silme ve onaysız production deploy yasaktır.

## Yedekten geri dönüş

- Tüm ref'ler: `all-refs.bundle` (`git bundle verify` ile doğrulandı).
- Worktree bazlı WIP: `worktrees\<sıra>-<ad>\tracked.patch`, `staged.patch`, `untracked.tar`, `env/`.
- Ref bazlı yedek: `refs/backup/20261207/*` (35 worktree).
- Geri yükleme örneği:
  ```powershell
  git worktree add C:\geri\<ad> <refs/backup/20261207/...>
  git -C C:\geri\<ad> apply "C:\Users\Pc\Documents\alfa-trader-backups\2026-12-07\worktrees\<sıra>-<ad>\tracked.patch"
  tar -xf "...\untracked.tar" -C C:\geri\<ad>
  ```

## Taşınmayı bekleyen benzersiz geliştirme

- `origin/devin/1785231147-konfluens-cakisma` → `c72c273` "Paylasim kartinda duygu/ceza kalemlerini konfluensten ayir". Canlı `e660635`'te bu ayrım yok. Temmuz'dan kaldığı ve `index.html` çok değiştiği için doğrudan cherry-pick uygun değil; Web yüzeyinde yeniden uygulanmalı.
- `feature/alfa-ui-refactor` → `7f5bbf7` yalnızca release notu; kod değeri yok.
- `origin/claude/code-analysis-alpha-page-mrb4po` → `bd611ea` yalnızca geçici dosya temizliği; kod değeri yok.

## Eski oturumlar

`web-controls-sprint` klasörü artık ortak değildir. Oradaki `.session-claim` ve `artifacts/` yalnızca arşivdir. Aşağıdaki worktree'ler yedeklendiği için güvenle kapatılabilir:

`web-controls-sprint`, `charts-site-integration-20261202`, `magazine-paste-bot-20261203`, `magazine-readable-layout-20261203`, `magazine-restore-original-20261203`, `magazine-screen-fit-20261203`, `magazine-update-flow-20261203`, `C:\ALFA-CHARTS-MOBILE`, `kilo\worktree-pool\alfa-charts-mobile-*`.
