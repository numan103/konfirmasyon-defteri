# Sade eğitim / üye Charts / kişisel Influencer

Durum: **yerel, yayımlanmadı**. Commit/push/merge/deploy yok.
`.session-claim` ve `artifacts/` önceden vardı; dokunulmadı.
Charts Checklist/Hesaplayıcı ve grafik motoru değiştirilmedi.
Genel release gate **BLOCKED / NO-GO** kalır.

## Bulgular

Finding: Influencer herkesin menüsündeydi; genel admin veya eski alım onayı
özel içeriğe erişebiliyordu.
Surface: shared
Root cause: Menü/rota ücretsizdi; API admin veya onaylı siparişi yeterli sayıyordu.
Regression test: `tests/education-offers-v2.test.mjs` owner/API kontrolleri
önce FAIL; `education-simple.browser.mjs` hesap değişiminde özel sayfanın
kapanmaması için önce FAIL.
Fix: `index.html`, `lib/auth.mjs`, `lib/influencer-content.mjs`, `api/ai.mjs`.
Artık menü, doğrudan rota, kütüphane, ilerleme, fiyat ve sipariş API'leri
yalnız mevcut `ADMIN_EMAIL` sahibi için açık. Diğer adminler de kapalı.
Özel fiyat isteği JWT'li `siteFetch` kullanır. Hesap değişimi açık Influencer
sayfasını kapatır ve önceki içerik temizleme akışını korur.
Bu özellikteki owner kararı genel hesap rolünü/üyeliğini yükseltmez.

Finding: Portföy adı ve tek seçenekli açılır menü gereksiz bir adım yaratıyordu.
Surface: shared
Fix: `index.html`. Desktop ve mobilde **Alfa Portföy** doğrudan
`?page=portfoy&portfoyTab=alpha` bağlantısı. Eski kişisel kayıtlar/panel arşivi
silinmedi; kişisel girişler menüden tamamen çıkarıldı.
Regression test: yeni browser regresyonunda gerçek tıklama ve sayfa durumu;
`tests/my-portfolio.test.mjs` yeni doğrudan bağlantı sözleşmesi.

Finding: Yeni kayıt ve premium üyeler Charts için ayrıca hesap izni bekliyordu.
Surface: shared
Root cause: API metadata izni, menü scoped feature grant'i gerektiriyordu.
Regression test: `education-offers-v2.test.mjs` önce FAIL.
Fix: `api/access.mjs`, `index.html`, `assets/site-features.mjs`.
Charts tüm oturum açmış üyelere açık; anonim API oturumu admin yapılmaz.
Piyasa/veri/watchlist işlemlerinde JWT, rate limit, allowlist ve no-store
kontrolleri korunur. `charts-members` rozeti mevcut 48 saatlik kayıt defterini
kullanır; notifier/workflow çalıştırılmadı. Grafik motoru/CSS değişmedi.

Finding: Eğitim sayfası üç eski paket, büyük posterler ve tekrar eden açıklamalarla
karışıktı; yeni fiyat/süreler eski sözleşmelerin üstüne yazılmamalıydı.
Surface: shared
Regression test: `education-offers-v2.test.mjs` yeni fiyat/cadence önce FAIL;
`tests/edu-access.test.mjs` yeni paketlerin eski ders kimliklerini açması önce FAIL.
Fix:
- `assets/edu-plans-model.mjs`: yalnız yeni vitrinde `EDU_OFFERS`:
  - `mentorship`: **100 USD veya 25K+** Breakout/Propr.
  - `coaching`: **350 USD veya 50K+**, **3 takvim ayı, haftada 2 birebir ders**.
  Sabit bir toplam seans sayısı uydurulmadı. Eski `video/live/personal`
  kimlikleri, 50/99/250 tutarları ve 100K yükseltmesi yalnız geriye uyumluluk/
  önceki kayıtlar için korunur; yeni vitrinde yoktur.
- `assets/edu-plans.mjs`, `assets/edu-simple.css`, `assets/edu-curriculum.mjs`:
  içindekiler → ücretsiz videolar → program → iki paket → küçük partner kartları
  → tek katılım açıklaması. Verilen görselin yedi konu grubu metin olarak
  işlendi; görseldeki doğrulanmamış performans yüzdeleri iddia olarak kullanılmadı.
- `assets/edu-checkout.mjs`, `edu-application.mjs`, `lib/education-crm.mjs`:
  doğru fiyat, hesap büyüklüğü, coaching sıklığı, Propr alım beyanı.
  Breakout ilk alım şartı korunur; Propr'a yeni bir ilk-alım şartı eklenmez.
  Tüm uygunluk manuel onaylıdır; başvuru erişimi otomatik açmaz.
- `assets/education-crm.mjs`, `education-crm-model.mjs`: takvimli coaching
  sabit ders adedi gibi gösterilmez. Sabit haklar ve program sayıları ayrıdır.
  Önceki onaylı adetler korunur; CSV takvimli programı açık belirtir.
- `lib/edu-access.mjs`: yeni mentorship/coaching onayı önceki video/canlı ders
  etiketleriyle uyumludur. Ücretsiz temel dersler yeni kayıt ve premium için
  aynı ücretsiz erişimde kalır; diğer ücretli içerik kontrolü sunucudadır.

Finding: Propr görseli büyük kalıyor ve ortak partner şeridinde bulunmuyordu.
Surface: shared
Fix: İki partner kartında eşit, en fazla 150px görsel; mobile 130px.
`assets/site-partners.mjs`, `assets/partners/propr.svg`: ortak şeride Propr
metin işareti, mevcut bağlantı/kod. Diğer referanslar değiştirilmedi.
Erişilebilir logo sayısı 3→4; kopyalar klavye/ağaçtan gizli kalır;
pause/reduced-motion korunur.

Finding: Ana sayfadaki eğitim bağlantıları `btn` sınıfıyla geliyordu ama ana sayfa
kapsamında düğme stili yoktu; varsayılan bağlantı mavisi eski-mor taramasına takıldı.
Surface: shared
Root cause: `assets/edu-plans.css` içindeki `.eduplans a.btn` kuralı yalnız eğitim
sayfasına kapsamlıydı.
Regression test: `tests/browser/alfa-ui-rollout-p5.browser.mjs` ana sayfa kabuğunda
`legacy purple remains btn:color,btn:color,btn:color` ile önce FAIL.
Fix: `assets/edu-simple.css` ana sayfa eğitim eylemleri için tema değişkenli,
en az 44px yüksekliğinde düğme görünümü; sürüm anahtarı `?v=2`.
Doğrulama: p5 tüm genişliklerde PASS.

Finding: Ana sayfada eğitim teklifi ve işlem kanalı koşulları birlikte görünmüyordu.
Surface: shared
Fix: `index.html`, `assets/edu-plans.mjs`, `assets/edu-simple.css`.
Yeni eğitim bölümü iki fiyat/alternatif alımı ve kanal koşullarını gösterir:
referansla **OKX veya Bybit + aylık 400.000 USD üzeri hacim** veya
**10K Breakout / Propr hesap alımı**. Ücretsiz videolara, programa ve işlem
kanalına girişler var. Bu değişiklik koşulların sunumudur; yeni otomatik
borsa hacim izleyicisi, üyelik migration'ı veya production onay yazımı yok.
Mevcut hesap izinleri topluca değiştirilmedi.

## Takip: 100/350 paket farkı

Finding: İki paket kartı aynı ağırlıkta görünüyor ve $350'nin $100'e göre ne
eklediği tek bakışta okunamıyordu.
Surface: shared
Root cause: Kartlarda yalnız üç kısa madde vardı; "mentorship içeriği" ile
"birebir ders" farkı ortak bir tabloda karşılaştırılmıyordu.
Regression test: `education-simple.browser.mjs` ve `edu-plans.browser.mjs`
önce FAIL; kart içerik listeleri, "Neler dahil?", 6 satırlık karşılaştırma ve
dil değişimi doğrulanıyor.
Fix: `assets/edu-plans.mjs`, `assets/edu-simple.css`, `index.html`.
- Her kartta program türü etiketi, kime uygun olduğu ve dört maddelik
  **Neler dahil?** listesi var.
- Coaching'in ilk maddesi **Mentorship içeriğinin tamamı**; ardından 3 ay
  boyunca haftada 2 birebir ders, kişisel strateji/risk/psikoloji çalışması ve
  kendi işlemlerinin değerlendirilmesi geliyor.
- Mentorship'ta 1 ay boyunca 4 canlı grup dersi ve işlem grubu var; birebir
  ders yok.
- `#education-paid` altında **Fark tek bakışta** tablosu: video, birebir ders,
  kişisel işlem değerlendirmesi, süre, minimum hesap ve odak. Mobilde satırlar
  yığılıyor, yatay taşma yok.
- Ana sayfa mini kartında coaching **Mentorship’ın tamamı + 3 ay · haftada 2
  birebir ders** olarak ayrışıyor.
- Yeni ders sayısı veya kazanç garantisi uydurulmadı; süre/adetler mevcut
  25K/50K, 1 ay/4 ders ve 3 ay×2 ders sözleşmesinden türetildi.
- Sürüm anahtarları: `edu-plans.mjs?v=13`, `edu-simple.css?v=3`.

Doğrulama: unit **1367/1367 PASS**; `education-simple`,
`edu-plans`, `member-education`, `alfa-ui-f0`, `alfa-ui-rollout-p2`,
`alfa-ui-refactor-v2`, `alfa-ui-rollout-p5`, `content-workspace` ve
`education-crm` browser testleri PASS. Bu takip yayımlanmadı; açık onay
bekliyor.

## Verification

- `node --test tests/*.test.mjs`: **1367/1367 PASS**;
  `.qa-reports/education-simple-unit.log`.
- `education-simple.browser.mjs --url=http://127.0.0.1:4199`: **PASS**;
  owner/admin/free/ref/guest, 390/768/1440, iki tema, menü/rota, gerçek portföy
  tıklaması, iki fiyat, yedi konu, dört ücretsiz ders, doğru checkout tutarı,
  küçük partnerler, ana sayfa koşulları, özel sayfanın hesap değişiminde kapanması.
- `member-education.browser.mjs`: **PASS**; 390/768/1024/1440,
  rol geçişleri, light/dark gerçek renkler ve 4.5 kontrast, iki dil, fiyatlar.
- `edu-plans.browser.mjs`: **PASS**; 320px dahil responsive, içindekiler,
  görsel yüklenmesi, partner pause/reduced-motion, iki dil ve SPA.
- `edu-checkout.browser.mjs`: **PASS**; 100 USDT, değişmeyen TRC20 adresi,
  login handoff, TXID ve onay beyanı, mükerrer ödeme önleme, 50K Breakout
  formu, serbest hesap adı, mobil merkezleme ve logout temizliği.
- Tam nightly `-MaxAttempts 1`: **49/51 PASS, fail=2, retried=0**
  (`.qa-reports/all-20261201-213208`). Kalan iki hata önceden bilinen mobil
  hatalardır: `alfa-mobile-controls-fixes` (44px) ve
  `alfa-drawing-experience` (eksik undo).
- `git diff --check`: PASS; yalnız Windows LF/CRLF uyarıları.
- Görseller: `.qa-reports/education-simple/education-{width}.png`, `home.png`.
  Desktop ve telefon görünümü gözle incelendi; DOM/state temel sözleşmedir.

## Değişen eski test sözleşmeleri

Eski metadata-only Charts, tüm adminlere Influencer, üç eski eğitim fiyatı,
büyük hero posteri, üç partner ve portföy açılır menüsü beklentileri artık
kullanıcının yeni talebiyle çelişiyordu. Bu testler atılmadı; yeni sözleşmeye
göre güncellendi. Eski sipariş/hak testleri geriye uyumluluğu hâlâ doğrular.
Legacy CRM browser testi eski alımı sentetik bir trigger ile yeniden açar;
bu eski paket yeni vitrinde tekrar yayınlanmaz.

Risk: Ortak auth/menü/başvuru modülleri web ve mobil siteyi etkiler. Charts
erişimi genişlediği için mevcut rate-limit'ler korunur; kapasite yük testi bu
çalışmanın kapsamı değildir. Coaching seans günleri manuel planlanır; yeni
takvim otomasyonu yoktur. Genel QA tamamen yeşil ilan edilmedi.
Gerçek hesap, gerçek sipariş/ödeme, credential veya production yazımı yok.
