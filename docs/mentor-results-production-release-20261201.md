# Mentor sonuçları production yayını — 1 Aralık 2026

- Yetki: kullanıcı açıkça “tamam hadi yayınlayalım bakalım” dedi.
- Hedef: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- Yayınlanan commit: `8d6f8a147ee6d20a7c3a5fa750fdc38dd8417df4`.
- Deployment: `8118b058-2e05-48b9-89cc-7b4fe9892994`.
- Sabit URL: https://8118b058.alfa-traders.pages.dev.
- Önceki production / rollback: `6831fb9c-ea8c-47ec-aaf8-642af395da83`,
  kaynak `daa857c`.
- Rollback URL: https://6831fb9c.alfa-traders.pages.dev.

## Kapsam

Günlük R toplamının önceki toplamı tekrar 1000 ile çarpması düzeltildi.
Ana sayfa ve işlem akışındaki R etiketleri en fazla bir ondalık gösterir;
1.001 gibi artıklar +1R olur, gerçek 2.3 gibi sonuçlar korunur.
Trader Ahmet'in kümülatif grafiği işlem listesinin en altında,
varsa yönetici kontrollerinden sonra gösterilir.

Önceki çalışmanın before/after parite eşleştirmesi ve teyit bekleyen tek
sonuç görseli de yayına dahildir; teyitsiz sonuçlar performans eğrisine girmez.
Günlük bias runner/workflow kodu commit'te bulunur ancak GitHub'a push veya
workflow aktivasyonu yapılmadı. Telegram gönderimi açılmadı.

## İzolasyon ve doğrulama

- Yayın mevcut production `daa857c` üstünden yapıldı; eski mobil commit'ler
  geri alınmadı veya GitHub'a yeniden gönderilmedi.
- `git archive` ile yalnızca commit içeriği geçici yayın klasörüne çıkarıldı.
  `.env`, `.session-claim`, `artifacts/` ve QA raporları pakete alınmadı.
- Wrangler Worker/Functions derlemesi ve production deploy başarılı.
- Pages listesi Production / main / 8d6f8a1 kaydını doğruladı.
- Canlı HTTP 200 ve SHA-256 eşleşmesi: `index.html`, yedi mentor JS/CSS
  varlığı; ayrıca mobil koruma için `assets/alfa-charts.mjs`,
  `assets/alfa-watchlist.mjs`, `assets/alfa-charts-mobile.css`,
  `alfa-charts.html`, `sw.js`.
- Yayın öncesi full unit: **1350/1350 PASS**.
- Yayın öncesi nightly: **49/51 PASS, fail=2, retried=0**;
  bilinen 44px mobil hedef ve eksik undo aksiyonu hataları sürüyor.
  Rapor: `.qa-reports/all-20261201-133405`.
- Canlı statik dosyalarla `mentorship-trades.browser.mjs` ve
  `mentor-feed-access.browser.mjs`: **PASS**.
  API istekleri sentetik fixture ile karşılandı; gerçek hesap, kullanıcı verisi
  veya production yazımı kullanılmadı. Bu kontroller canlı özel veri akışının
  veya Telegram arşivinin doğrulaması değildir.

Git push/merge, staging deploy, DB migration ve production-smoke wrapper
çalıştırılmadı. Genel release-readiness kaydı **BLOCKED / NO-GO** olarak kaldı.
Ortak mentor modeli/API özet hassasiyeti değişti; chart engine, replay ve
paper trading değiştirilmedi.
