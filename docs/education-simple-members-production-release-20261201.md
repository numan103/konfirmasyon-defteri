# Sade eğitim / üye Charts / kişisel Influencer production yayını

- Yetki: kullanıcı “tamam yayına alalım” dedi.
- Hedef: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- Yayınlanan commit: `9e709fd8c24d6fbfed2d13a01985636bc014eb88`.
- Deployment: `59c069a2-5864-4ffb-a706-bde6f10c91a7`.
- Sabit URL: https://59c069a2.alfa-traders.pages.dev.
- Rollback: `df7eeaf3-07aa-48d5-b639-db778dd93e92`,
  kaynak `3dc2f49`.
- Rollback URL: https://df7eeaf3.alfa-traders.pages.dev.

## Kapsam

`index.html`, `assets/edu-plans.mjs`, `assets/edu-plans-model.mjs`,
`assets/edu-curriculum.mjs`, `assets/edu-simple.css`:
Charts tüm giriş yapmış üyelere açıldı ve `YENİ` rozeti korundu; Influencer
yalnız sahibe görünür; Portföy menüsü doğrudan **Alfa Portföy** bağlantısı.
Eğitim; içindekiler, ücretsiz videolar, yedi bölümlük program ve iki ücretli
paket ($100 mentorship / $350 coaching) üzerinden yeniden düzenlendi.
Eski 50/99/250 USD kayıtları ve ders hakları geriye uyumluluk için korunur ama
yeni vitrinde yayınlanmaz. Propr, Breakout ile eşit küçük görselle partner
şeridine eklendi. Ana sayfaya eğitim girişi ve işlem kanalı koşulları geldi.

`assets/edu-checkout.mjs`, `assets/edu-application.mjs`,
`assets/education-crm*.mjs`, `lib/education-crm.mjs`, `lib/edu-access.mjs`:
doğru tutar, hesap büyüklüğü, coaching takvimi, Propr alım beyanı ve manuel
onay akışı. `lib/influencer-content.mjs`, `lib/auth.mjs`, `api/ai.mjs`:
Influencer owner-only API kapısı. `api/access.mjs`: üye Charts erişimi.

İlgili regresyon testleri aynı commit'te. Ayrıntılı bulgu/dosya kaydı:
`docs/education-simple-members-qa-20261201.md`.

## İzolasyon

Temiz `git archive` export'undan deploy edildi:
`C:\Users\Pc\AppData\Local\Temp\opencode\education-simple-9e709fd`.
`.env`, `.session-claim`, `artifacts/`, `.qa-reports/` export'ta yok.
Git push/merge, staging yayını, DB migration, gerçek hesap/ödeme yazımı,
Telegram gönderimi veya notifier/bias workflow aktivasyonu yapılmadı.
Production smoke wrapper çalıştırılmadı.

## Verification

- Yayın öncesi tam nightly: **49/51 PASS, fail=2, retried=0**;
  `.qa-reports/all-20261201-213208`. Unit **1367/1367 PASS**.
  Kalan iki hata önceden bilinen mobil hatalardır:
  `alfa-mobile-controls-fixes` (44px hedef) ve
  `alfa-drawing-experience` (eksik `undo`). Bu yayında bu iki davranış
  değiştirilmedi.
- Deployment listesi **Production / main / 9e709fd** kaydını doğruladı.
- Canlı SHA-256: **12/12 MATCH** (ana HTML ve değişen 11 statik varlık).
  `/index.html` 308 ile `/` adresine yönleniyor; kök HTML baytları export ile
  birebir aynı.
- Canlı sentetik browser testleri (gerçek hesap/ödeme yok):
  - `education-simple.browser.mjs`: PASS; iki paket, ücretsiz dersler,
    owner-only Influencer, üye Charts, doğrudan portföy, kompakt partnerler,
    ana sayfa koşulları.
  - `member-education.browser.mjs`: PASS; 390/768/1024/1440, roller, iki dil,
    kontrast, yeni fiyatlar.
  - `edu-plans.browser.mjs`: PASS; içindekiler, 7 bölüm, partner şeridi,
    pause/reduced-motion, 320px taşma yok, iki dil.
  - `edu-checkout.browser.mjs`: PASS; 100 USDT, login handoff, TRC20, TXID,
    50K Breakout formu, otomatik onay yok, mobil.
  - `charts-feature-nav.browser.mjs`: PASS; üye erişimi, admin yükseltmesi yok,
    hesap izolasyonu.
- `alfa-ui-rollout-p5.browser.mjs` canlıda ilk turda standalone sayfalarda
  stil dosyası yarışı nedeniyle FAIL verdi; ürün hatası değildi. Test
  `waitUntil: 'load'` ile sertleştirildi (`041cd4f`, yalnız test) ve canlı +
  yerel tekrarında PASS aldı. Bu test commit'i deploy edilmedi; yayın kaynağı
  `9e709fd` olarak kalır.
- `git diff --check`: PASS; yalnız Windows LF/CRLF uyarıları.

## Risk

- Ortak auth/menü/başvuru modülleri web ve mobil kabuğu etkiler.
- Charts erişimi genişledi; mevcut rate limit ve JWT kontrolleri korunur,
  kapasite yük testi bu çalışmanın kapsamı dışındadır.
- Coaching seans günleri manuel planlanır; yeni takvim otomasyonu yoktur.
- Genel release gate **BLOCKED / NO-GO** kalır; iki bilinen mobil hata açıktır.
