# Site sadeleştirme ve grafik içi işlem araçları — 1 Aralık 2026

## Finding

Ana menü ikincil modüllerle kalabalıktı. Kullanıcı gelir/gider girişini kaldırmayı,
haftalık değerlendirme / çalışma panosu / zaman / stratejiyi Ek'e taşımayı,
Checklist ve hesaplayıcıyı Charts içine almayı ve Influencer'ı en sağa taşımayı istedi.

Surface: shared — ana site masaüstü/telefon menüsü ve Alfa Charts araç arayüzü.

## Fix / dosyalar

- `index.html`: gelir/gider, checklist, calculator ve ikincil araçların ana menü
  girişleri kaldırıldı. Alfa Charts doğrudan bağlantı; Influencer son bağlantı.
  Zaman/strateji Ek kartlarına eklendi; review/pano zaten bu dizindeydi.
  Taşınan araçlarda Ek aktif navigasyon öğesi olarak işaretlenir.
- Ek dizini artık üyelerin de erişebileceği bir kısayol sayfasıdır
  (`PAGE_TIER.ek=free`). Çocuk modüllerin premium/admin kuralları değişmedi:
  örneğin üye Zaman'ı açmaya çalıştığında hâlâ erişim sayfasına yönlenir.
- Kullanıcının sonraki düzeltmesiyle Gelir/Gider de Ek kartlarına eklendi;
  verileri, eski derin bağlantısı ve mevcut erişim kuralları korunur.
- `assets/alfa-chart-trade-tools-model.mjs`: emirden bağımsız long/short
  risk/miktar hesabı, pozitif/sonlu değer ve stop yönü doğrulamaları.
- `assets/alfa-chart-trade-tools.mjs`, `.css`: masaüstünde Araçlar menüsü,
  telefonda grafik menüsünde Hesaplayıcı ve Checklist. Açık parite, manuel
  giriş/stop/bakiye/risk, seçili grafikteki fiyatı al, risk/miktar/pozisyon çıktısı.
  Parite değişiminde eski giriş/stop/çıktı silinir. Çıktı seçili kotasyon para
  birimi ve baz varlık miktarıdır; lot/kontrat veya komisyon/kayma/kaldıraç hesabı
  değildir. Kontrat tanımı gerektiren endeks/vadeli araçlarda tahmin yapılmaz.
- `assets/chart-checklist-embed.mjs`, `.css`: mevcut kişisel checklist aynı
  kökenli panelde yeniden kullanılır. Normal oturum ve üyelik kontrolü korunur;
  URL/mesajla token taşınmaz. Kayıtlı parite mevcutsa seçilir; yoksa kriter
  klonlamak yerine açık uyarı gösterilir. Panel kapat/aç seçimleri korur.
- `assets/alfa-charts.mjs`: yalnız araç başlatıcısı ve salt-okunur sembol/fiyat
  callback'i eklendi. Çizim/replay/execution mantığı değiştirilmedi.
- `alfa-charts.html`: yeni CSS ve `alfa-charts.mjs?v=134`.
- `assets/site-guide.mjs`: kaldırılan menü öğelerinin yerine Charts açıklaması;
  `index.html` içindeki import `v=8`.

## Regression test

- `tests/site-simplification.test.mjs`: önce FAIL, sonra PASS; menü/dizin
  sözleşmesi ve long/short hesap, sıfır/geçersiz fiyat/risk/stop doğrulamaları.
- `tests/browser/site-simplification.browser.mjs`: gerçek menü ve grafik;
  sentetik veriyle 390/768/1024/1440 px ve 844×390 landscape, overflow,
  long/short sonuçları, hatalı stopta eski çıktıyı kaldırma, parite değişimi,
  grafikten fiyat alma, kişisel checklist ve anonim erişim kapısı.
  Light/dark metin kontrastı >=4.5, telefon dialog yüksekliği <=%75,
  kapat/aç checklist seçimleri ve chart/drawing state korunması doğrulanır.
- Bu süreçte bulunan iki ek sorun için önce başarısız test yazıldı:
  light temada dialog metin kontrastı ve gereksiz kapalı dialog'un diğer
  grafik kontrollerinde çift eşleşme üretmesi. Tema değişkenleri kullanıldı,
  dialog DOM'a ilk açılışta eklenir.
- `tests/browser/admin-preview.browser.mjs`: legacy calculator navigasyonu artık
  kaldırılmış `tab-calc` yerine çalışan derin sayfa işlevini kullanır.
- Güncellenen eski sözleşmeler: `tests/new-badge.test.mjs`,
  `tests/whats-new.test.mjs`, `tests/home-extras.test.mjs`,
  `tests/pano-access.test.mjs`, `tests/browser/charts-feature-nav.browser.mjs`,
  `tests/browser/alfa-ui-f0.browser.mjs`. Menü sıra/rozet/adet beklentileri
  kullanıcının yeni düzenine göre değişti; erişim, kayıt defteri, reachability
  ve veri koruma doğrulamaları korunur.
- Cache beklentileri: `tests/cache-busting.test.mjs`,
  `tests/site-guide.test.mjs`.

## Verification

- `node --test tests/*.test.mjs`: **1352/1352 PASS**.
- `node tests/browser/site-simplification.browser.mjs --url=http://127.0.0.1:4199`:
  **PASS**. Playwright yolu: `C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs`.
- Admin preview browser: **PASS**, dört rol, appErrors=[].
  Sandbox modül yüklemeleri için yalnız yerel geçici CORS proxy kullanıldı;
  production CORS/çerçeve politikası değiştirilmedi.
- Nightly `-Url http://127.0.0.1:4199 -MaxAttempts 1`:
  **49/51 PASS, fail=2, retried=0**.
  `.qa-reports/all-20261201-154938`.
  Web kısmının tamamı geçti. Önceden mevcut mobil 44px hedef ölçüsü ve
  `missing edit action: undo` hataları devam ediyor.
- Görsel kanıt: `.qa-reports/site-simplification/calculator-{390,768,1024,1440}.png`.
- `git diff --check`: PASS, yalnız LF/CRLF uyarıları.

## Risk / sınırlar

Ortak chart giriş dosyasına ve HTML'e küçük entegrasyon eklendiğinden değişiklik
hem web hem telefonu etkiler; gece taraması bu yüzden çalıştırıldı. Genel QA
iki eski mobil hata nedeniyle tamamen yeşil değildir. Checklist paneli mevcut
uygulamayı yükler; yeni bir backend/checklist veri modeli oluşturulmadı.
Mevcut finansal hesaplayıcı, kayıtlar, backend/auth, DB şeması, execution,
partner linkleri değiştirilmedi.

Bu görevde commit/push/merge/deploy ve production smoke yapılmadı.
`docs/alfa-charts-release-readiness.md` **BLOCKED / NO-GO** olarak korunur.
Önceden mevcut `.session-claim` ve `artifacts/` dosyalarına dokunulmadı.
