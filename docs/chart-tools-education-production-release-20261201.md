# Görünür Charts araçları + üye menüsü/Eğitim production yayını

- Yetki: kullanıcı “tamam canlıya koyalım” dedi.
- Hedef: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- Yayınlanan commit: `b11f82e1263c9bf2e378256a3e97ffea250ecafc`.
- Deployment: `c5a4b51b-5ff7-400e-b8c7-1a8b9bd0071d`.
- Sabit URL: https://c5a4b51b.alfa-traders.pages.dev.
- Önceki production / rollback: `a62d6324-5b6c-4710-8cea-cc8c58787f10`,
  kaynak `84fa6344347d0362105dcbeff87d5a1bc5d60e25`.
- Rollback URL: https://a62d6324.alfa-traders.pages.dev.

## Kapsam ve dosyalar

- `alfa-charts.html`, `assets/alfa-charts.mjs`,
  `assets/alfa-chart-trade-tools.mjs`, `.css`: tekli grafikte sağ üstte doğrudan
  Checklist ve Hesaplayıcı; telefonda üst sağda adlarını taşıyan giriş.
  Core v135, araç JS/CSS v2.
- `index.html`: Yönetim ve Ek yalnız yönetici menüsünde; başlangıç/premium
  görünümleri sade. Eğitim adı ve ilgili çeviri/kısayollar tutarlı.
- `assets/edu-plans.mjs`, `.css`: Eğitim tanıtımı, açık ücretli/Breakout katılım
  koşulları, grup devam şartı, okunabilir light tema; JS v10 / CSS v8.
- İlgili regresyon testleri ve iki QA raporu aynı commit'e dahil.
  Ayrıntılar: `docs/chart-trade-tools-entry-qa-20261201.md`,
  `docs/member-navigation-education-qa-20261201.md`.

## İzolasyon

`git archive` ile temiz commit kopyası deploy edildi. `.env`, `.session-claim`,
`artifacts/` ve `.qa-reports/` pakete alınmadı. Git push/merge, staging deploy,
DB migration, gerçek kullanıcı/ödeme yazımı ve Telegram gönderimi yapılmadı.
Mevcut fiyatlar, ders hakları, cüzdan/partner bağlantıları ve chart execution
korundu; mobil CSS/watchlist/SW değiştirilmedi.

## Verification

- Yayın öncesi full unit: **1352/1352 PASS**.
- Son nightly: **49/51 PASS, fail=2, retried=0**;
  `.qa-reports/all-20261201-183711`. Önceden mevcut iki mobil hata:
  44px hedef ölçüsü ve `missing edit action: undo`.
- Yeni iki browser regresyonu yerelde ve **https://alfa-trader.com** üzerinde PASS:
  - `chart-trade-tools-entry.browser.mjs`: görünürlük, viewport, gerçek hit
    target, Checklist/Hesaplayıcı açılışı; telefon/tablet/desktop/landscape.
  - `member-education.browser.mjs`: guest/free/premium/admin, rol değişimi,
    menü görünürlüğü, iki dil, koşullar, fiyatlar, light/dark kontrastı,
    390/768/1024/1440 px ve overflow.
  Canlı statik varlıklar yüklenir; tüm API/piyasa trafiği sentetik fixture ile
  karşılanır. Gerçek hesap, özel veri veya production ödeme kullanılmaz.
- Wrangler Worker/Functions derlemesi ve deploy başarılı; Pages listesi
  **Production / main / b11f82e** kaydını doğruladı.
- Canlı HTTP 200 + SHA-256 eşleşmeleri: HTML'ler, Charts core, araç JS/CSS,
  Eğitim JS/CSS, korunmuş mobil CSS/watchlist/SW (10 dosya).
  İlk dağıtım kontrolünde tek araç JS yanıtında geçici hash farkı görüldü;
  ardından özel alan ve sabit deployment URL'sinin içerikleri karşılaştırıldı
  ve tam hash kontrolü yeniden çalıştırılarak 10/10 eşleşme doğrulandı.

Risk: Ortak kabuk iki yüzeyi etkiler. Genel QA, bilinen iki mobil hata nedeniyle
tamamen yeşil değildir. Üye menüsünde gizlemek backend yetkilendirmesinin yerine
geçmez; mevcut izinler korunur. Çoklu grafik gömülü panellerine yeni giriş
kontrolleri eklenmedi. Genel gate **BLOCKED / NO-GO** olarak kalır.

Production-smoke wrapper çalıştırılmadı; bu yayın o genel gate'i değiştirmez.
