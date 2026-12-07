# Alfa Charts - Oturum Rehberi

> **Live base:** `origin/main` — **sabit bir SHA değil.** Her görev başında `scripts/alfa-preflight.ps1` ile canlı olarak doğrulanır.
> **Development workspace:** `C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks` — Tüm geliştirme bu tek workspace'de yapılır.
> **Pasif worktree'ler:** `web` ve `mobile` worktree'ler pasif durumdadır, geliştirme için kullanılmaz.
> **Production deployment:** Yapılmadı; Cloudflare Pages Git Provider: No. Manuel `wrangler pages deploy` gerektirir.

## Zorunlu kural

Her oturum **sadece** `C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks` worktree'sinde çalışır. Eski "üç oturum aynı klasörde" düzeni kapalıdır ve worktree'ler pasif durumdadır.

Herhangi bir işe başlamadan önce `AGENTS.md` içindeki **Mandatory start protocol** adımlarını çalıştırın. İlk adım:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1
```

- `0` → güncel, devam.
- `15` → temiz ağaçta `-Sync` ile `origin/main` birleştir.
- `11` → kirli ağaç; **veriyi koru, dur**.
- `12` → workspace salt-okunur; burada geliştirme yapma. Tüm development `other-tasks` worktree'inde yapılır.
- `14` → merge çakıştı ve geri alındı; dur.

## Güncel Development Workspace

| Yüzey | Worktree | Branch | Kapsam |
|---|---|---|---|
| **Other Tasks** (varsayılan) | `C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks` | `work/other-tasks` | Coinalyze, schedule, deploy, Telegram/bias, magazine, genel işler ve ortak dosyalar |
| **Web (pasif)** | `C:\Users\Pc\Documents\alfa-trader-worktrees\web` | `work/web` | Sadece inceleme/raport için, geliştirme **değildir** |
| **Mobil (pasif)** | `C:\Users\Pc\Documents\alfa-trader-worktrees\mobile` | `work/mobile` | Sadece inceleme/raport için, geliştirme **değildir** |

Üst worktree sadece referans/inceleme için tutuluyor; tüm kod/development `other-tasks`'te yapılır.

`main` `origin/main` ile eşit ve force push yapılmadı.

## `main` ve Entegrasyon

`main` `origin/main` ile senkron. Force push yapılmadı.

`main` workspace için **salt-okunur**. Yalnızca kontrollü entegrasyon script'i günceller:

```powershell
# 1) Görev branch'inde önce güncellik ve test
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1 -Sync

# 2) Kuru prova (main'e dokunmaz)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/other-tasks -DryRun

# 3) Onaylı entegrasyon (merge + test + normal push)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/other-tasks -Approve
```

Entegrasyon kapıları:

- görev worktree'si temiz,
- görev branch'i `origin/` üzerinde push edilmiş,
- görev branch'i `origin/main`i içeriyor,
- değişen ortak dosyaların claim'i `other-tasks` worktree'sine ait,
- test kapısı geçiyor (bilinen tek hata tolere edilir, başka hata tolere edilmez),
- `main` worktree'si temiz ve `origin/main`'in gerisinde değil,
- merge `--no-commit` ile hazırlanır, `main` üzerinde tekrar test edilir, ancak sonra commit edilir,
- çakışma veya test hatasında merge geri alınır, `main` değişmez.

Her entegrasyon öncesi `refs/alpha/integration/<zaman>-<branch>` rollback ref'i oluşturulur. Production deploy bu adımın parçası değildir.

## Ortak Dosya Sahipliği (Tek Workspace)

Workspace içinde tek paylaşılan claim dizini:

```text
C:\Users\Pc\Documents\alfa-trader-worktrees\.claims
```

Kullanım:

```powershell
# Düzenlemeden önce sahiplen
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action acquire -Path AGENTS.md -Purpose "kısa görev"

# Durumu gör
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action list

# Commit öncesi denetim
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action audit

# Integrasyondan sonra bırak
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action release -Path AGENTS.md
```

Claim atomik oluşturulur; ilk alan worktree sahibidir. Başka worktree aynı path'i almaya çalışırsa `exit 1` alır. `-Force` yalnızca sahibin onayıyla kullanılmalıdır. 24 saatten eski veya worktree'si silinmiş claim'ler `list` çıktısı `stale` görünür; otomatik silinmez.

## Test ve Production Kapısı

```powershell
node --test "tests/*.test.mjs"
```

- **Bilinen baseline:** 1426 test / 1425 pass / 1 fail.
  Tek hata: `tests/mentorship-trades.test.mjs` → "plain chat and images without a leading pair never enter the trade feed" (3 MB fotoğraflı `GOLD short girdim` mesajı trade olarak sayılıyor). Bu hata canlı commit'te de vardır; **gizlenmez**, ayrı bir düzeltme konusudur. Entegrasyon kapısı yalnızca bu tek hatayı tolere eder.
- Production'a yalnızca kullanıcı açıkça onay verdiğinde çıkılır.
- Deploy öncesi ilgili testler ve QA yüzeyi geçmeli; deploy sonrası canlı `index.html` blob'u deploy edilen commit ile karşılaştırılmalı.
- Deploy raporunda commit, deployment ID ve geri dönüş için önceki deployment ID yazılmalı.
- `git push --force`, branch/worktree silme ve onaysız production deploy yasaktır.

## Tek Workspace Geliştirme

Tüm geliştirme (`Web`, `Mobil`, `Coinalyze`, `Telegram`, `Dergi` ve diğerleri):

- **Sadece:** `C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks`
- **Değil:** Diğer worktree'ler (`web`, `mobile`) pasif durumdadır, geliştirme **yapılmaz** burada.

Görev türüne göre geçiş yapmadan, tüm dosyalar ve işlemler `other-tasks` worktree'sinde yapılır.

## OpenCode Oturumu

OpenCode'da yeni oturum **sadece** `C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks` klasörü ile açılır.

Yardımcılar:

```powershell
# Durum kontrolü
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-open.ps1 -Surface list

# Tek workspace OpenCode
OpenCode.exe "C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks"
```

## Eski Worktree'ler

Aşağıdaki worktree'ler **pasif durumdadır**, geliştirme için kullanılmaz:

- `C:\Users\Pc\Documents\alfa-trader-worktrees\web`
- `C:\Users\Pc\Documents\alfa-trader-worktrees\mobile`

Bu worktree'ler sadece archival/referans amaçlı tutuluyor. Geliştirme talimatları AGENTS.md ve SESSION.md'deki **single workspace** talimatına uymak zorundadır.

## Yedekten Geriye Dönüş

- Tüm ref'ler: `all-refs.bundle` (`git bundle verify` ile doğrulandı).
- Worktree bazlı WIP: `worktrees\<sıra>-<ad>\tracked.patch`, `staged.patch`, `untracked.tar`, `env/`.
- Ref bazlı yedek: `refs/backup/20261207/*` (35 worktree).
- Geri yükleme örneği:

```powershell
git worktree add C:\geri\<ad> <refs/backup/20261207/...>
git -C C:\geri\<ad> apply "C:\Users\Pc\Documents\alfa-trader-backups\2026-12-07\worktrees\<sıra>-<ad>\tracked.patch"
tar -xf "...\untracked.tar" -C C:\geri\<ad>
```

## Benzersiz Geliştirme (Korunuyor)

- `origin/devin/1785231147-konfluens-cakisma` → `c72c273` "Paylasim kartinda duygu/ceza kalemlerini konfluensten ayir". Canlıda bu ayrım yok. Temmuz'dan kaldığı ve `other-tasks` içeriği çok değiştiği için doğrudan cherry-pick uygun değil; `other-tasks` içinde yeniden uygulanmalı.
- `feature/alfa-ui-refactor` → `7f5bbf7` yalnızca release notu; kod değeri yok.
- Canlı worktree'deki bias WIP'i ve `C:\ALFA-CHARTS-MOBILE` WIP'i yedekte; sahiplerinin incelemesi bekleniyor. Bu iki çalışmaya dokunulmaz.

## Özet

Bu rehber, Alfa Charts geliştirme için **tek workspace** (`other-tasks`) kullanımını standartlaştırır. Worktree'ler pasif tutulur, tüm geliştirme `other-tasks`'te yapılır, ve mevcut güvenlik/entegrasyon protokolleri korunur.
