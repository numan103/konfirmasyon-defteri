# İçerik Stüdyosu / eğitim / ölçüm düzenlemesi

Durum: Kullanıcının sonraki “tamam yayına al” onayıyla production'a yayımlandı.
Kaynak `3dc2f49`; deployment `df7eeaf3-07aa-48d5-b639-db778dd93e92`.
Push/merge veya staging deploy yapılmadı.
Yayın/rollback kaydı: `docs/content-workspace-production-release-20261201.md`.
Charts Checklist/Hesaplayıcı dosyaları değiştirilmedi. Genel release gate
`BLOCKED / NO-GO` olarak kaldı. Gerçek hesap, ödeme veya production yazımı yok.

## Bulgular ve kapsam

Finding: Ana sayfa dergi önizlemesi ve kapak/içindekiler gerçek okuma sayılıyordu.
Surface: shared
Root cause: `home` da dergi izleyicisine bağlanıyordu; sunucu açılışı ve herhangi
bir sayfa kaydını yeterli sayıyordu.
Regression test: `tests/analytics-reading-regression.test.mjs`; önce FAIL.
Fix: `index.html`, `api/analytics.mjs`.
Yeni tanım: dergi sayfasını açmış oturumda içerik bölümünde en az 5 saniye aktif
süre; kapak, içindekiler ve kapanış hariç. Mevcut 5 saniyelik gerçek ziyaret
eşiği kullanılır. Geçmiş özetler yeniden hesaplanır, ham kayıtlar silinmez.

Finding: Sahibin/test hesaplarının ziyaretleri gerçek kullanıcı sonuçlarını şişiriyordu.
Surface: shared
Root cause: Genel admin filtresi, ayrı ücretsiz/premium test kimliklerini kapsamıyordu.
Regression test: `tests/analytics-reading-regression.test.mjs`; önce FAIL.
Fix: `api/analytics.mjs`.
Sunucudan çözülen e-posta eşleşmesiyle sahibin bilinen hesabı,
`deneme123@gmail.com` ve `deneme1234@gmail.com` ziyaret, eğitim ilgi ve erişim
dönüşüm toplamlarından çıkarılır. Ek kimlikler `ANALYTICS_EXCLUDED_EMAILS`
virgüllü listesiyle tanımlanabilir. İstemcinin yolladığı e-posta güvenilmez.
Çıkış yapmış anonim ziyaret sahibin hesabıyla güvenilir şekilde eşlenemez.
Tam adresi verilmeyen diğer premium kimlikler tahmin edilmedi.

Finding: Ek tüm yöneticilere açıktı; Portföyüm girişleri artık istenmiyor.
Surface: shared
Regression test: `tests/content-organization.test.mjs`,
`tests/charts-feature-access.test.mjs`, `tests/browser/content-workspace.browser.mjs`.
Fix: `index.html`, `assets/my-portfolio.mjs`, `assets/content-workspace.css`.
Ek menüsü ve doğrudan rota yalnız `ADMIN_EMAIL` sahibine açık.
Diğer yönetici yetkileri değiştirilmedi. Portföyüm girişleri gizlenir; eski
bağlantı paylaşılan portföye gider. Kişisel modül başlatılmaz, arşiv kayıtları
okunmaz/dönüştürülmez/silinmez; Alfa Portföy etkilenmez.
`daily-theme-portfolio-tabs.browser.mjs` eski pozisyon oluşturma sözleşmesi
yerine emekliye ayrılma, arşivin aynı kalması ve hesap izolasyonunu doğrular.

Finding: Günlük notlar ve eğitim yönetimi yeterince ayrışmıyordu.
Surface: shared
Regression test: `tests/browser/content-workspace.browser.mjs`.
Fix: `index.html`, `assets/content-workspace.css`.
Numaralı çalışma alanları, açıklamalı seçim kartları, sade başlık/aksiyonlar,
responsive liste/editör düzeni, günlük not araması, yayın durumu filtresi,
sonuç sayacı. Yayınlama/editör/taslak işlemleri mevcut akışı kullanır.

Finding: Ücretsiz temel konular ve partner katılım yolları açık değildi.
Surface: shared
Regression test: `tests/content-organization.test.mjs`; Propr/ücretsiz politika önce FAIL.
Fix: `assets/edu-plans.mjs`, `assets/edu-application.mjs`,
`assets/edu-checkout.mjs`, `assets/education-crm-model.mjs`,
`assets/education-crm.mjs`, `lib/edu-access.mjs`, `lib/education-crm.mjs`,
`assets/partners/propr-trader-ahmet.jpg`, `index.html`,
`assets/content-workspace.css`.
Teknik/temel/psikoloji/onchain (`teknik, temel, psikoloji, onchain`) ücretsiz
başlangıç çatısı altında; sunucu projeksiyonu bu bölümlerdeki dersleri ücretsiz
sunar. Gelişmiş ücretli bölümler kilitli kalır. Saklanan doküman için migration
yapılmaz. Paketlerde 50 USD video veya 10K+ partner hesabı; 25K+ mentorship/
işlem grubu; 50K+ birebir/ek ders basamakları gösterilir.
Mevcut 50/99/250 USDT, cüzdan, ders adetleri ve eski 100K Breakout hakkı korunur.
Propr ayrı başvuru/CRM/analitik yolu; kod `traderahmet`, bağlantı
`https://app.propr.xyz/r/TRADERAHMET`. Propr kanıtı Breakout kanıtından ayrı
tekillik anahtarına sahiptir. Başvuru otomatik erişim vermez, uygunluk manuel
onaylanır. Gönderilen partner görseli yerel dosya olarak kullanıldı.

## Verification

- Full unit: **1360/1360 PASS**; `.qa-reports/content-workspace-unit.log`.
- `content-workspace.browser.mjs --url=http://127.0.0.1:4199`: **PASS**;
  390/768/1440, mod geçişleri, arama/durum filtresi, overflow, Portföyüm'ün
  açılamaması, sentetik Propr formu gönderimi. Page errors = [].
- `member-education.browser.mjs --url=http://127.0.0.1:4199`: **PASS**;
  owner/admin/guest/free/ref, 390/768/1024/1440, iki dil/tema, kontrast,
  ücretsiz konular/Propr linki, eski tutarlar.
- `daily-theme-portfolio-tabs.browser.mjs --playwright=...`: **PASS**;
  arşiv baytları korunur, yeni kişisel kayıt/fiyat isteği yok, tema izolasyonu.
- İlk nightly, retries=0: **44/51 PASS**;
  `.qa-reports/all-20261201-200420`. Dört eski fixture Ek'i tüm adminlere
  açık varsayıyordu: site-feature-gating, charts-feature-nav, alfa-ui-f0,
  alfa-ui-rollout-p3. Yeni owner-only sözleşmesine göre güncellendiler;
  test atılmadı. `alfa-workspace` ayrıca satır 619'da 10 saniye zaman aşımı verdi.
  Önceden bilinen iki mobil hata: 44px hedef ve eksik undo.
- Fixture düzeltmeleri sonrası tam nightly: **48/51 PASS, fail=3, retried=0**;
  `.qa-reports/all-20261201-201436`. Workspace zaman aşımı tekrar etmedi.
  İki bilinen mobil hataya ek olarak `alfa-ui-f0`, CSS ile emekliye ayrılan
  `tab-portfoy-mine` bağlantısını hâlâ erişilebilir hedef sayıyordu.
  Bu hedef görünürlük sayımından çıkarıldı ve ayrıca computed `display:none`
  olması açıkça doğrulandı. Son bağımsız `alfa-ui-f0.browser.mjs` turu
  **PASS** (390/768/1024/1440, tablet admin/guest); ürün kodu değiştirilmedi.
  Tüm nightly'nin 49/51 geçtiği iddia edilmez: son tam tur 48/51'dir.
  Bir başlatma 1 saniyelik background timeout nedeniyle test sonucu üretmeden
  durdu; normal süre limitiyle yeniden başlatıldı.
- `git diff --check`: PASS (yalnız Windows LF/CRLF uyarıları).
- Kanıtlar: `.qa-reports/content-workspace/`,
  `.qa-reports/member-education/`.

Risk: Ortak site kabuğu, eğitim erişim projeksiyonu ve ölçüm backend'i iki
yüzeyi etkiler. Telefon Charts/touch kodu değiştirilmedi. Ek UI/rota kısıtı
çocuk modüllerin backend yetkilendirmesinin yerine geçmez; mevcut izinleri
korunur. Tam QA yeşil ilan edilmedi; yayın yalnız açık kullanıcı onayıyla yapıldı.
