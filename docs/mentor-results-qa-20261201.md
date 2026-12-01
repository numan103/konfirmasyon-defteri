# Mentor sonuçları: günlük toplam ve kümülatif yerleşimi

Finding: Ana sayfadaki aynı günün sonuçları toplanırken önceki toplam tekrar
ölçekleniyor; +1R / -1R, +999R; +1R / +1R ise +1.001R olabiliyordu.
İşlem akışında premium/admin için kaldırılan kümülatif grafik en alta geri istendi.

Surface: shared — mentor sonuç modeli/API özetleri ve web/phone mentor arayüzleri.

Root cause: `group.delta = Math.round((group.delta + record.r) * 1000)`
önceki binlik toplamı her iterasyonda yeniden 1000 ile çarpıyordu.
R etiketleri ayrıca üç ondalık gösteriyordu.

Regression test:
- `tests/mentorship-trades.test.mjs`: küsürat/işaret/özet regresyonları,
  düzeltmeden önce FAIL, sonrasında PASS.
- `tests/browser/mentor-before-after.browser.mjs`: aynı gün +1/-1, +1/+1,
  üç işlem, 1.001 artığı ve gerçek 2.3 sonucu; yeni test düzeltmeden önce FAIL.
- `tests/browser/mentor-feed-access.browser.mjs`: gerçek ana sayfa render'ında
  iki BTC kaydının toplamı +2R; free/premium/admin akışının son öğesi kümülatif
  grafik; 390/768/1024/1440 px, light/dark overflow kontrolleri.
- `tests/browser/mentorship-trades.browser.mjs`: +1.001 yerine +1R ve alt grafik.

Fix:
- `assets/mentor-curve.mjs`: yalnız yeni R eklenirken ölçekleme; ortak R formatı.
- `assets/mentor-feed-model.mjs`: bir ondalık hassasiyetle tam sayı bazlı toplama,
  küçük artıkların ve negatif sıfırın temizlenmesi. 2.3 gibi gerçek sonuçlar korunur.
- `assets/mentorship-trades.mjs`, `assets/mentorship-trades.css`: kümülatif
  grafik pager ve varsa admin kontrollerinden sonra, akışın son öğesi.
- `assets/mentor-before-after.mjs`, `assets/mentor-results-preview.mjs`,
  `index.html`: modül/CSS cache sürümleri.
- `tests/mentor-before-after.test.mjs`: yeni asset sürümleri.
- `docs/mentorship-trades.md`: yerleşim/format sözleşmesi.

Verification:
- `node --test tests/*.test.mjs`: PASS 1350/1350.
- İlgili üç browser testi: PASS (Playwright, sentetik anonim fixture verileri).
- `admin-preview.browser.mjs`: PASS, dört rol, uygulama hatası yok.
  Yerel 4199 sunucusu sandbox frame modüllerine CORS header sağlamadığı için
  bu test 43991 portundaki geçici yerel CORS proxy üzerinden çalıştırıldı;
  ürün sunucusu/güvenlik ayarları değiştirilmedi.
- Nightly: 49/51 PASS, fail=2, retried=0.
  Rapor: `.qa-reports/all-20261201-133405`.
  Önceden görülen iki mobil hata sürüyor: `alfa-mobile-controls-fixes`
  (44px hedef ölçüsü), `alfa-drawing-experience` (missing edit action: undo).
- `git diff --check`: PASS (yalnız CRLF uyarıları).

Risk: Ortak mentor özetleri artık en fazla bir ondalık hassasiyetle hesaplanır;
kaynak kayıtlar/DB şeması değiştirilmedi. Teyit bekleyen sonuçlar eğriye girmez.
Chart engine, replay, paper trading ve mobil ajanın dosyalarına dokunulmadı.
Mobil commit `daa857c` korunuyor. Bilinen mobil hatalar sebebiyle genel QA yeşil değil.

Release: commit/push/merge/deploy ve production smoke yapılmadı.
`docs/alfa-charts-release-readiness.md` BLOCKED / NO-GO olarak kalır.
