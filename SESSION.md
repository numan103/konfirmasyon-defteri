# Oturum rehberi — güncel kaynak

> Son güncelleme: 2026-12-07
>
> **Live base:** `origin/main` — **sabit bir SHA değil.** Her görev başında `scripts/alfa-preflight.ps1` ile canlı olarak doğrulanır.
> **Anlık fotoğraf:** Bu dosyanın son düzenlendiği anda `origin/main` = `0e1c0ea` + bu koordinasyon commit'i. SHA'yı ezberlemeyin; script'i çalıştırın.
> **Canlı doğrulama:** `https://alfa-trader.com/` üzerindeki `index.html` blob'u `7ba9836c2e459f023f96e44d801588c6bcef1950`; production'daki `index.html` ile birebir aynı.
> **Production deployment:** `2b49c401-6073-4af4-941a-6f8ff28785aa`, source `121b669`. Production'a çıkmak için ayrı ve açık kullanıcı onayı gerekir.
> **Cloudflare:** Pages projesi `alfa-traders`, **Git Provider: No**. Git push otomatik deploy etmez; production yalnızca manuel `wrangler pages deploy` ile güncellenir.
> **Yedek:** `C:\Users\Pc\Documents\alfa-trader-backups\2026-12-07\`

## Zorunlu kural

Her oturum **kendi worktree'sinde** çalışır. Eski "üç oturum aynı klasörde" düzeni kapalıdır.
Herhangi bir işe başlamadan önce `AGENTS.md` içindeki **Mandatory start protocol** adımlarını çalıştırın. İlk adım:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1
```

- `0` → güncel, devam.
- `15` → temiz ağaçta `-Sync` ile `origin/main` birleştir.
- `11` → kirli ağaç; **veriyi koru, dur**.
- `12` → salt-okunur branch; burada geliştirme yapma.
- `14` → merge çakıştı ve geri alındı; dur.

## Güncel worktree düzeni

| Yüzey | Worktree | Branch | Upstream | Kapsam |
|---|---|---|---|---|
| Web | `C:\Users\Pc\Documents\alfa-trader-worktrees\web` | `work/web` | `origin/work/web` | Desktop/tablet: grafik, indicator/pane, workspace, explorer, watchlist, range menüleri |
| Mobil | `C:\Users\Pc\Documents\alfa-trader-worktrees\mobile` | `work/mobile` | `origin/work/mobile` | Telefon/landscape/touch: FAB, tool sheet, carousel, swipe, PWA/share/alarm |
| Other Tasks | `C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks` | `work/other-tasks` | `origin/work/other-tasks` | Coinalyze, schedule, deploy, Telegram/bias, magazine, genel işler ve ortak dosyalar |

Üç branch de `main` ile aynı base'den türetildi ve GitHub'a push edildi. `main` artık canlı kodu içeriyor (`origin/main` ile eşit).

- **Canlı eşitlik / prova:** `C:\Users\Pc\.local\share\opencode\worktree\345b6f\alfa-staging` → `staging/live-sync-20261207`. Feature geliştirilmez; yalnızca deneme ve karşılaştırma.
- **Arşiv (salt-okunur):** `web-controls-sprint`, `charts-site-integration-20261202`, `magazine-*`, `C:\ALFA-CHARTS-MOBILE`, `feature/iphone-mobile-v1`, `feature/alfa-ui-refactor` ve `refs/backup/20261207/*`. Bu dallardan yeni iş başlatılmaz.

## `main` ve entegrasyon

`main` artık `origin/main` ile senkron. Force push yapılmadı; eski `main` commit'i `refs/backup/20261207/01-...` altında duruyor.

`main` ajanlar için **salt-okunur**. Yalnızca kontrollü entegrasyon script'i günceller:

```powershell
# 1) Görev branch'inde önce güncellik ve test
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1 -Sync

# 2) Kuru prova (main'e dokunmaz)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/web -DryRun

# 3) Onaylı entegrasyon (merge + test + normal push)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/web -Approve
```

Entegrasyon kapıları:

- görev worktree'si temiz,
- görev branch'i `origin`e push edilmiş,
- görev branch'i `origin/main`i içeriyor,
- değişen ortak dosyaların claim'i görev worktree'sine ait,
- test kapısı geçiyor (bilinen tek hata tolere edilir, başka hata tolere edilmez),
- `main` worktree'si temiz ve `origin/main`in gerisinde değil,
- merge `--no-commit` ile hazırlanır, `main` üzerinde tekrar test edilir, ancak sonra commit edilir,
- çakışma veya test hatasında merge geri alınır, `main` değişmez.

Her entegrasyon öncesi `refs/alpha/integration/<zaman>-<branch>` rollback ref'i oluşturulur. Production deploy bu adımın parçası değildir.

## Ortak dosya sahipliği (worktree'ler arası gerçek kilit)

Worktree başına `.session-claim` **yeterli değildir**; her worktree kendi kopyasını görür. Bunun yerine tek paylaşılan claim dizini kullanılır:

```text
C:\Users\Pc\Documents\alfa-trader-worktrees\.claims
```

Kullanım:

```powershell
# Düzenlemeden önce sahiplen
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action acquire -Path index.html,AGENTS.md -Purpose "kısa görev"

# Durumu gör
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action list

# Commit öncesi denetim
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action audit

# Entegrasyondan sonra bırak
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action release -Path index.html,AGENTS.md
```

Claim atomik oluşturulur; ilk alan worktree sahibidir. Başka worktree aynı path'i almaya çalışırsa `exit 1` alır. `-Force` yalnızca sahibin onayıyla kullanılmalıdır. 24 saatten eski veya worktree'si silinmiş claim'ler `list` çıktısında `stale` görünür; otomatik silinmez.

## Güncellik ve senkronizasyon akışı

1. `scripts/alfa-preflight.ps1` çalıştırılır (fetch + remote + branch + temizlik + `origin/main` karşılaştırması).
2. Ağaç temiz ve branch izinliyse `-Sync` ile `origin/main` birleştirilir. Bu işlem geçmişi yeniden yazmaz; yalnızca merge/ff yapar.
3. Ağaç kirliyse hiçbir şey yapılmaz; WIP korunur ve raporlanır.
4. Çakışma olursa `git merge --abort` ile temiz başlangıç durumuna dönülür.
5. Görev bitince değişiklikler commit edilir, normal push edilir, `alfa-integrate.ps1` ile `main`e alınır.

`main` ilerledikçe diğer iki yüzey `-Sync` ile aynı tabana çekilir. Böylece sabit SHA takibi gerekmez.

## Test ve production kapısı

```powershell
node --test "tests/*.test.mjs"
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-web.ps1 -Url http://127.0.0.1:8787 -Unit
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-mobile.ps1 -Url http://127.0.0.1:8787 -Unit
```

- **Bilinen baseline:** 1426 test / 1425 pass / 1 fail.
  Tek hata: `tests/mentorship-trades.test.mjs` → "plain chat and images without a leading pair never enter the trade feed" (3 MB fotoğraflı `GOLD short girdim` mesajı trade olarak sayılıyor). Bu hata canlı commit'te de vardır; **gizlenmez**, ayrı bir düzeltme konusudur. Entegrasyon kapısı yalnızca bu tek hatayı tolere eder.
- Production'a yalnızca kullanıcı açıkça onay verdiğinde çıkılır.
- Deploy öncesi ilgili testler ve QA yüzeyi geçmeli; deploy sonrası canlı `index.html` blob'u deploy edilen commit ile karşılaştırılmalı.
- Deploy raporunda commit, deployment ID ve geri dönüş için önceki deployment ID yazılmalı.
- `git push --force`, branch/worktree silme ve onaysız production deploy yasaktır.

## Yeni oturum açma

OpenCode'da yeni oturum **yalnızca** şu üç klasörden açılır:

- Web: `C:\Users\Pc\Documents\alfa-trader-worktrees\web`
- Mobil: `C:\Users\Pc\Documents\alfa-trader-worktrees\mobile`
- Other Tasks: `C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks`

Yardımcılar:

```powershell
# Durum
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-open.ps1 -Surface list

# Desktop OpenCode
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-open.ps1 -Surface web

# Terminal (CLI) OpenCode
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-open.ps1 -Surface web -Cli
```

Eski `C:\Users\Pc\Documents\Default Project\repo-konfirmasyon` artık **kontrol/entegrasyon checkout'u**dur; geliştirme için kullanılmaz. Orada açılan oturum `main` branch'i nedeniyle preflight'ta `read-only` alır. Ek olarak `.opencode/opencode.json` içindeki yerel guard, o klasörde `edit`, `git commit/merge/push/reset/clean/stash/checkout/worktree` işlemlerini reddeder. Guard yerel ve untracked'dır; `git status`u kirletmemesi için `.git/info/exclude` içine eklendi.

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

- `origin/devin/1785231147-konfluens-cakisma` → `c72c273` "Paylasim kartinda duygu/ceza kalemlerini konfluensten ayir". Canlıda bu ayrım yok. Temmuz'dan kaldığı ve `index.html` çok değiştiği için doğrudan cherry-pick uygun değil; Web yüzeyinde yeniden uygulanmalı.
- `feature/alfa-ui-refactor` → `7f5bbf7` yalnızca release notu; kod değeri yok.
- `origin/claude/code-analysis-alpha-page-mrb4po` → `bd611ea` yalnızca geçici dosya temizliği; kod değeri yok.
- Canlı worktree'deki bias WIP'i ve `C:\ALFA-CHARTS-MOBILE` WIP'i yedekte; sahiplerinin incelemesi bekleniyor. Bu iki çalışmaya dokunulmaz.

## Eski oturumlar

`web-controls-sprint` klasörü artık ortak değildir. Oradaki `.session-claim` ve `artifacts/` yalnızca arşivdir. Aşağıdaki worktree'ler yedeklendiği için güvenle kapatılabilir:

`web-controls-sprint`, `charts-site-integration-20261202`, `magazine-paste-bot-20261203`, `magazine-readable-layout-20261203`, `magazine-restore-original-20261203`, `magazine-screen-fit-20261203`, `magazine-update-flow-20261203`, `C:\ALFA-CHARTS-MOBILE`, `kilo\worktree-pool\alfa-charts-mobile-*`.

`channel-stop-photos-20261204` worktree'si commit edilmemiş bias WIP'i yüzünden **kapatılmamalıdır**.
