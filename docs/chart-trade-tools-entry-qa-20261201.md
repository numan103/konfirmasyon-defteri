# Charts: Checklist / Hesaplayıcı girişlerini görünür yapma

Finding: Kullanıcı araçları grafikte bulamadığını bildirdi. Önceki sürüm iki
aracı genel “Araçlar” menüsünün altında saklıyordu; telefon girişleri de yalnız
menü açılınca görünüyordu.

Surface: shared — desktop/tablet, telefon ve landscape Charts kabuğu.

Root cause: Genel menü adı özelliği anlatmıyor, grafik üzerinde doğrudan
Checklist/Hesaplayıcı girişleri bulunmuyordu. Canlı HTML'in core v134 ve araç
modülü v1 sunduğu HTTP ile doğrulandı; kodun yayında olmaması iddia edilmedi.

Regression test: `tests/browser/chart-trade-tools-entry.browser.mjs`.
Önce mevcut canlı sürümde sentetik piyasa verisiyle FAIL verdi:
`390: tools must be visible without guessing a menu`.
Gerçek hesap/özel veri/ödeme kullanılmadı; API ve piyasa trafiği mock edildi.

Fix:
- `assets/alfa-chart-trade-tools.mjs`: tekli grafiğin sağ üst kontrollerinde
  doğrudan **Checklist** ve **Hesaplayıcı** düğmeleri. Telefonda üst sağda
  **Checklist · Hesaplayıcı** girişi; aynı dialog içindeki iki sekmeye ulaşılır.
  Mevcut mobil menü kısayolları da çalışmaya devam eder.
- `assets/alfa-chart-trade-tools.css`: görünür girişler; telefon hedefi >=44px,
  safe-area payları, parite şeridi/FAB üzerinde yeni engelleyici yerleşim yok.
- `assets/alfa-charts.mjs`: araç importu v2.
- `alfa-charts.html`: core v135 ve araç CSS v2.
- `tests/cache-busting.test.mjs`: tüm ilgili import/cache sürümleri.
- `tests/browser/site-simplification.browser.mjs`: yeni doğrudan girişlerden
  açma; mevcut hesap/parite/checklist seçim ve erişim doğrulamaları korunur.

Verification:
- Yeni browser regresyonu PASS: 390×844, 768×1024, 1024×900, 1440×1000,
  844×390. Düğmeler görünür, viewport içinde ve `elementFromPoint` ile
  gerçekten tıklanabilir; iki panel de açılır. Console errors=[].
- `site-simplification.browser.mjs`: PASS; pariteye bağlı hesap, hatalı stop,
  parite değişiminde temizlik ve checklist kapat/aç seçimleri korunur.
- Full unit: 1352/1352 PASS.
- Nightly `-Url http://127.0.0.1:4199 -MaxAttempts 1`:
  49/51 PASS, fail=2, retried=0; `.qa-reports/all-20261201-183711`.
  Yalnız önceden mevcut mobil 44px hedef ve eksik undo hataları sürüyor.
- Görseller: `.qa-reports/chart-trade-tools-entry/entry-{width}x{height}.png`.

Risk: Ortak kabuk/asset sürümleri web ve telefonu etkiler; hesaplama modeli,
checklist verileri, chart/replay/paper execution değiştirilmedi. Gömülü çoklu
grafik panellerine yeni kabuk kontrolleri eklenmedi.
Bekleyen üye menüsü/Eğitim düzenlemeleri ayrı çalışma olarak korunur.

Bu düzeltme yereldir; bu görevde commit/push/deploy yapılmadı. Genel gate
`docs/alfa-charts-release-readiness.md` içinde BLOCKED / NO-GO olarak kaldı.
