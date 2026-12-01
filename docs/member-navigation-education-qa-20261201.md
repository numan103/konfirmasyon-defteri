# Üye menüsü ve Eğitim sadeleştirmesi — 1 Aralık 2026

## Finding / Surface / Root cause

Finding: Ücretsiz/premium hesaplarda Ek ve Yönetim görünüyordu. Eğitim sayfası
katılım koşullarını dağınık sunuyor, light temada açıklama kontrastı düşük kalıyordu.

Surface: shared — ana site masaüstü/telefon navigasyonu ve Eğitim arayüzü.

Root cause:
- Yönetim görünürlüğü yönetici rolü yerine içinde görünen herhangi bir bağlantıya
  bağlanmıştı; ücretsiz kullanıcıya açık Erişim bağlantısı tüm grubu görünür yapıyordu.
- Ek dizini önceki görevde üyelere açılınca menü görünürlüğü de doğrudan bundan türedi.
- Eğitimde mobil CSS `order` kuralları DOM okuma sırasını değiştiriyordu.
  Light tema gövde renkleri bazı ikincil metinleri açık fonda düşük kontrastta bırakıyordu.

## Fix / dosyalar

- `index.html`: Yönetim ve Ek menüleri yalnız yöneticiye gösterilir; telefon
  stüdyo/analitik/erişim menü girişleri de buna uyar. Yönetici → ücretsiz →
  premium geçişinde eski görünürlük kalmaz. Ek ilk render'da da gizlidir.
  Üyelerin erişim/bağlama CTA'ları ve mevcut doğrudan sayfa izinleri korunur.
- Görünen ad **Eğitim** / **Education**: masaüstü, telefon, ana sayfa, içerik
  kısayolları ve çeviri anahtarı tutarlı hale getirildi.
- `assets/edu-plans.mjs`: daha kısa ana aksiyonlar; üç eğitim karşılaştırması;
  **Ücretli eğitim** ve **Breakout ile eğitim** için ayrı, katlanmadan görünen koşullar.
  USDT/TRC20, TXID, manuel onay, ilk kayıt/ilk hesap uygunluğu, hesap-eğitim
  eşleşmeleri ve 100K'da toplam dört özel ders açıklandı. İkinci aydan sonraki
  grup devam şartı ve kalıcı video hakkı ayrı gösterilir.
- `assets/edu-plans.css`: mobil/masaüstünde aynı okuma sırası, küçültülmüş
  poster, iki koşul kartı, light tema için sayfaya özel okunabilir renkler.
  CTA'lar en az 44px; klavye odakları görünür.
- Cache: `edu-plans.css?v=8`, `edu-plans.mjs?v=10`.

Fiyatlar **50 / 99 / 250 USDT**, modeldeki ders hakları, cüzdan adresi,
affiliate bağlantıları ve ALFA kodu değiştirilmedi. Breakout'un güncel
drawdown/hedef/yasak işlem eşikleri doğrulanmış bir kaynak olmadan uydurulmadı;
firma hesabına özgü işlem/değerlendirme kuralları için mevcut resmi siteye yönlendirilir.

## Regression test

- `tests/browser/member-education.browser.mjs`: ürün değişikliğinden önce
  ücretsiz Yönetim görünürlüğünde FAIL. Guest/free/premium/admin, rol değişimi,
  390/768/1024/1440 px, gerçek light/dark yüzeyler, overflow, görünür koşullar,
  sabit fiyatlar, başvuru düğmeleri, çeviri ve görsel yüklemeleri doğrulanır.
  Hero, koşullar ve ana CTA için kontrast >=4.5 kontrol edilir.
- Yeni kontrast kontrolü düzeltmeden önce light temada FAIL verdi.
  Sonuçlar CSS geçişleri bittikten sonra ölçülür; geçişin ortası durum sanılmaz.
- Kullanıcının yeni isteğiyle eskimiş menü/başlık/CSS-order/cache beklentileri
  güncellendi; fiyat, izin, partner, ödeme veya başvuru güvenlik testleri silinmedi:
  - `tests/edu-plans.test.mjs`, `tests/site-partners.test.mjs`
  - `tests/alfa-ui-refactor-v2.test.mjs`, `tests/alfa-ui-rollout-p2.test.mjs`,
    `tests/alfa-ui-rollout-p4.test.mjs`
  - `tests/browser/alfa-ui-f0.browser.mjs`,
    `tests/browser/alfa-ui-refactor-v2.browser.mjs`,
    `tests/browser/alfa-ui-rollout-p2.browser.mjs`,
    `tests/browser/charts-feature-nav.browser.mjs`,
    `tests/browser/site-simplification.browser.mjs`.

## Verification

- Full unit: **1352/1352 PASS**.
- `member-education.browser.mjs`: **PASS**.
- `edu-plans.browser.mjs`: **PASS**; iki dil, üç fiyat, ders hakları,
  100K fırsatı, kod kopyalama, görseller ve partner bağlantıları korunur.
- `edu-checkout.browser.mjs`: **PASS**; sentetik oturum, TRC20/TXID ve
  Breakout bildirimi, pending durumu, otomatik onay olmaması.
- `site-simplification.browser.mjs`: **PASS**; Charts checklist/hesaplayıcı korunur.
- Admin preview browser: **PASS**, dört rol, appErrors=[].
  Sandbox için yalnız geçici yerel CORS proxy kullanıldı.
- Son geniş tarama: **49/51 PASS, fail=2, retried=0**.
  `.qa-reports/all-20261201-164502`.
  Web bölümü yeşil. Önceden mevcut iki mobil chart hatası (44px hedef ölçüsü
  ve `missing edit action: undo`) devam ediyor.
- Görsel kanıt: `.qa-reports/member-education/education-{width}-{light,dark}.png`.
- Tüm testler yerel ve sentetik; gerçek hesap, ödeme veya production veri yazımı yok.

## Risk / Release

Ortak ana menü her iki yüzeyi etkiler; chart engine, mobil chart dosyaları,
backend/auth, DB şeması ve finansal hesaplar değiştirilmedi. Menü gizleme,
sunucu yetkilendirmesinin yerine geçmez; mevcut izin kontrolleri korunur.
Ek eski doğrudan bağlantısıyla açılabilir, ancak üye ana menüsünde yer almaz.

Bu görevde commit/push/merge/deploy ve production smoke yapılmadı.
`docs/alfa-charts-release-readiness.md` **BLOCKED / NO-GO** olarak kaldı.
Önceden mevcut `.session-claim` ve `artifacts/` değiştirilmedi.
