# Alfa Edu · İçerik Stüdyosu

## Tek akış: Eğitim İçerikleri

- İçerik Stüdyosu yalnız kurs içeriğine odaklanır: kanal → bölüm → konu → not/video ağacı.
- Günlük notlar / günün yazısı istemci yüzeyinden tamamen kaldırıldı. Ana sayfada, eğitim sayfasında, menüde ve stüdyoda günlük not paneli, sekmesi veya kısayolu yoktur.
- Mevcut ücretsiz dersler ve paid gating korunur.
- Günlük görevler (`daily-tasks`) ve defterdeki **Günlük Plan** ayrı özelliklerdir; bu kaldırmadan etkilenmez.

## Kullanım

1. Gerçek yönetici hesabıyla menüden **İçerik Stüdyosu** veya doğrudan **`?page=edustudio`**. Analitik/admin panelinde de kısayol bulunur.
2. Stüdyo tek çalışma alanıyla açılır: ortada kanal → bölüm → konu ağacı, altında **Öğrenci görünümü** denetçisi ve düzenleme paneli. Sol sabit kenar çubuğu yoktur; ekleme/silme ve taşıma düğmeleri ilgili bölüm ve konunun içinde durur.
3. Kanalı seç; bölüm başlığındaki **+ Yeni konu** ve konu başlığındaki **+ Not / + Video** ile dersleri yönet. YouTube bağlantısı isteğe bağlıdır; açıklama, trickler, görseller ve ek videolar aynı derste saklanır.
4. Konuyu başka bölüme, dersi başka konuya/bölüme taşımak için ilgili satırdaki **Bölüme taşı… / Taşı…** seçimini kullan. Sıralama için ders satırındaki ↑/↓ düğmeleri kalır.
5. **Öğrenci görünümü** paneli seçili bölümü ve dersi öğrencinin göreceği biçimde stüdyonun içinde gösterir; derse tıklayınca yayındaki içerik değişmeden düzenleme formu açılır. **Tam sayfada aç** gerçek öğrenci sayfasına geçer.
6. Açıklama/trick alanına **Ctrl+V** ile görsel yapıştır, forma dosya sürükle veya fotoğraf satırında dosya seç. Görsel altyazısı ve metin içindeki konumu düzenlenebilir.
7. **Kaydet** veya **Ctrl/Cmd+S**. Editör başarıdan sonra da açık kalır; tekrar kaydetmek aynı içeriği günceller, ikinci kopya oluşturmaz. Sunucu onaylamazsa yazı, görseller ve cihaz taslağı korunur.
8. **İçeriği önizle** kaydedilmemiş içerikle yalnız yazara görünen modal açar; **Yayındaki öğrenci görünümü** kaydedilmiş dersi açar.

Stüdyoda öğrenci değerlendirmesi, video oynatıcı veya paket satış kartı bulunmaz. Öğrenci değerlendirmeleri gerçek adminin öğrenci görünümünde de yüklenmez; üyelerdeki değerlendirme akışı korunur.

## Eğitim ve yönetici görünümü

- Premium/ref üye eğitim sayfasında varsayılan olarak **Sana açık** görünümünü görür: kendi açık/premium eğitimleri önce, ilerleme yalnız bu derslerin üzerinden hesaplanır. Kilitli içerik varsa **Pakete özel** sekmesi seçenek olarak durur; ücretsiz üyede bu sekme paketleri gösterir. Kilitli görünüm boşsa sekme gizlenir, paket seçeneği hero ve stüdyo bağlantısıyla kalır.
- Kartlarda kaç açık/kilitli ders olduğu ve eğitmen adı net yazılır; paket kartı yalnız ücretsiz karşılaştırma sayfasına götürür, ders içeriği veya erişim kodu içermez.
- Gerçek yönetici eğitim kataloğunda **Bölüm adını düzenle** araç çubuğunu görür. Bölüm seçilip düğmeye basılınca mevcut `sec-edit` akışı açılır; başlık değişir, `access` ve `plans` korunur, paid gating bozulmaz. Aynı işlem stüdyodaki **Bölümü düzenle** ile de yapılabilir.
- Yönetici analitik sayfası üstte tek tıkla kısayollarla açılır (İçerik Stüdyosu, Eğitim Paketleri, Başvurular, Üye Erişimi, Uygulamalar). Büyüme özeti, günlük görüntüleme grafiği ve öneriler **Büyüme & grafikler** başlığı altında katlanır; KPI kartları ve kısayollar açık kalır.

## Telegram arşivi (yalnız arka uç, emekli)

- Eski günlük not kayıtları ve Telegram ingestion uç noktaları geriye dönük uyumluluk için sunucuda durur: `view=daily-notes`, `view=telegram-inbox`, `&note=`, `&manage=`, `&photo=` ve `pdf-upload=1`.
- Bu uç noktalar hiçbir istemci sayfasından bağlı değildir; menü, ana sayfa, eğitim sayfası ve stüdyo günlük not göstermez veya yönetmez.
- Yönetim uç noktaları gerçek admin JWT ister; anonim istek `401`, üye isteği `403` alır. Public GET yalnız whitelist alanları döner.
- Kurs PDF yüklemesi mevcut `view=daily-notes&pdf-upload=1` rotasını kullanmaya devam eder.

## Alfa News dergisi

- Alfa News kanalındaki konular artık içeriğe göre ayrılır: `BTC -HTF` gibi paylaşımlar **BTC Bias**, `Makro…` paylaşımları **Makro**, diğerleri **Haber**, `alfakasim/6` yazar akışı **Teknik Analiz** bölümüne gider. Aynı kategori listesi ingestion, public API, okuyucu rozetleri, içindekiler ve admin seçicisinde birlikte kullanılır.
- Gün içi işlem/sonuç içerikleri dergiye girmez: `+R` sonuç satırları, `long/short/entry/stop`, parite önekli işlem paylaşımları ve otomatik işlem sınıflandırması dergi girişinde elenir. Düzenlemede kategori ve kaynak bağlantısı da güncellenir.
- Telegram fotoğrafları public `images` alanına `/api/tg?magPhoto=<file_id>` proxy URL’si olarak gelir; admin ham kaydı da aynı proxy’yi kullanır. İlk iki görsel hemen, sonrakiler lazy yüklenir. Proxy 404/bozuksa kırık ikon yerine açıklayıcı yer tutucu gösterilir; Telegram hotlink ve bot token’ı public cevapta yer almaz.

## İşlem akışı

- İşlem grubunda eski “📢 Kanal / 📊 İşlem / 📡 Onchain & Bias” filtreleri ve eski kanal-işlem listesi kaldırıldı. Mentor akışı tek yüzeyde **İşlemler / Bias görüşleri / Analiz & Onchain / Sonuçlar** ayrımı ve kısa bir açıklama ile gösterilir.
- Kümülatif R eğrisi işlem grubunda premium üye ve yöneticiye gösterilmez; giriş/kayıt yüzeyindeki herkese açık önizlemede kalır. Ücretsiz üyeler işlem akışında eğriyi görmeye devam eder. Eğrinin dayanağı (aktarılan teyitli sonuçlar, bağımsız getiri iddiası olmadığı) notta yazılıdır.
- Mentor görselleri eksikse tekrar dene düğmesi gösterilir; yeni kayıtlarda görsel alınamaması akışı engellemez. Geçmiş Telegram mesajları Bot API ile okunamadığı için eski bir paylaşıma sonradan fotoğraf eklemek mümkün değildir; düzeltme yeni gönderiler için geçerlidir.

## Eğitim içerikleri, taslaklar ve önizleme

- Yazarken hesap ID’sine özel **IndexedDB cihaz taslağı** tutulur. Bu otomatik sunucu kaydı/yayınlama değildir; yalnızca kendi yazdığın editör verisidir, kanal yanıtı önbelleği değildir.
- Başka sayfaya geçip dönebilir veya sayfayı yenileyebilirsin. Başlık, açıklama, trick, görseller, altyazılar, ek videolar ve erişim seçimi geri açılır.
- Eski cihaz taslaklarındaki `daily-add` / `daily-edit` kayıtları sessizce yok sayılır; kurs taslakları etkilenmez.
- **Kapat · taslağı sakla** içerik kaybetmeden editörü kapatır. **Taslağı sil** yalnız onaydan sonra cihaz taslağını kaldırır; yayındaki dersi silmez.
- **Kaydedilmemiş taslaklar** listesinden diğer taslaklara dönülür. Konusu silinen not taslağı, seçilen başka konuya yeni not olarak aktarılabilir. Taslaklar hesaba ve bu tarayıcıya özeldir; başka cihazda görünmesi için **Kaydet** gerekir.
- Cihaza yazma başarısızsa “saklandı” denmez; sekme belleğinde korunur ve sekmeyi kapatmadan önce uyarı verilir. Görsel hazırlanırken veya kalıcı kayıt sürerken kapatma uyarısı vardır.
- Aynı hesap için gelen `SIGNED_IN / USER_UPDATED / TOKEN_REFRESHED` olayları editörü sıfırlamaz. Gerçek hesap değişimi/çıkışta taslak önce yakalanır; eski hesabın editörü, görselleri ve modalı temizlenir. Geç dönen istekler hesap-epoch kontrolüyle eski veriyi geri koyamaz.
- Öğrenci görünümüne geçiş yazar formunu taşımaz/kapatmaz. Stüdyoya dönüşte kanal, bölüm, not ve kaydırma konumu korunur. Eşzamanlı yüklemeler tek isteği paylaşır; geçici ağ hatası mevcut çalışma alanını silmez.
- Görseller editörde ve okuyucu/önizleme ekranında tıklama veya klavyeyle büyütülür. Modalda yakınlaştır/uzaklaştır, sığdır ve kapat kontrolleri; büyük görselde kaydırma ve doğal Escape kapanışı bulunur.

## Depolama ve sınırlar

- Kanal yazımı gerçek JWT ile doğrulanır. Kanal oluşturma/silme ve owner/editor yönetimi yalnız admin içindir; mevcut owner/editor yalnız yetkili olduğu kanalı güncelleyebilir.
- Kanal dışındaki eğitim yazımları da korunur: eski bölüm eşitlemesi ve özellik duyurusu yalnız admin JWT, shortlink oluşturma oturumlu kullanıcı JWT gerektirir. Anonim istemci bu rotalara yazamaz.
- Paid içerik, ilgili CRM paketi veya mevcut admin/ref erişimi olmayan okuyuculara gönderilmez. Kanal sahibi/editörü kendi tam derslerini okuyabilir.
- Admin/ref yanıtları dahil kanal belgeleri ortak localStorage’a yazılmaz; eski ortak cache silinir. Yalnız yazarın değişiklikleri hesap-kapsamlı cihaz taslağına alınır.
- Yetkili kayıtta bütün kanal belgesi sunucuda AES-256-GCM ile şifrelenir. Legacy belge okunur; manuel production migrasyonu yapılmaz. Yorum sistemi de şifreli belgeyi okuyabilir.
- Anahtar: `EDU_CHANNEL_SECRET || EDU_CRM_SECRET || ANALYTICS_SECRET || SUPABASE_SERVICE_ROLE`; ayrı anahtar/AAD namespace’i kullanılır. **Seçilen secret değişmeden saklanmalı**; değişiklik eski içeriği okunamaz kılar. Yazım için service role gereklidir.
- Supabase projesi değiştiğinde `SUPABASE_SERVICE_ROLE` yeni DB anahtarına döner; bu anahtar şifreleme sırrı olarak kullanıldıysa eski kayıtlar çözülemez. Bu yüzden kalıcı şifreleme sırları DB anahtarından ayrılır: kanal/günlük için `EDU_CHANNEL_SECRET`, ilerleme için `EDU_PROGRESS_SECRET`, CRM için `EDU_CRM_SECRET`, analitik için `ANALYTICS_SECRET`, pano için `PANO_SECRET`, mentor işlemleri için `MENTOR_TRADES_SECRET`, influencer içerik kütüphanesi için `INFLUENCER_CONTENT_SECRET`. Bunlar eski kayıtların şifrelendiği değeri taşır; DB erişimi için yeni service-role ayrı kullanılır.
- Emekli günlük not akışı mevcut `edu_shared` içinde şifreli `edutg_<sha256>` satırları ve küçük `edudaily_index` özet satırı kullanmaya devam eder; yeni istemci bu satırları okumaz/yazmaz. En son 1000 not ve 2000 revision stamp tutulur; public cevap whitelist ile süzülür. SQL migrasyonu/yeni API function yoktur.
- Öğrenci ilerlemesi ve tamamlama belgeleri mevcut `edu_shared` içinde şifreli `eduprog_<hmac(user.id)>` satırlarında tutulur. Yeni tablo/API function yoktur; `api/edu-shared?kind=progress` GET/POST JWT ister, `private, no-store` döner ve service role olmadan boş/uydurma veri üretmez. Satır AAD/scope’u `progress:<64hex>`’tir; secret zinciri `EDU_PROGRESS_SECRET || EDU_CHANNEL_SECRET || EDU_CRM_SECRET || ANALYTICS_SECRET || SUPABASE_SERVICE_ROLE` kullanır. Secret rotation eski ilerleme/sertifika satırlarını okunamaz kılar.
- Bu değişiklik DB’nin mevcut RLS politikalarını değiştirmez. Doğrudan Supabase yazma izinleri ayrıca kısıtlı tutulmalıdır; uygulama uç noktasındaki JWT kontrolü DB izinlerinin yerine geçmez.
- En fazla 10 görsel/içerik; kaynak dosya PNG/JPEG/WebP ve ≤10 MB; çözümleme ≤40 MP. Görseller 1400 px’e küçültülür, kodlanmış görsel ≤450 KB. Kanal kaydetme isteği ≤2.8 MB; boyut aşımında sessiz kırpma yerine hata gösterilir. Daha büyük arşivlerde görsel URL’leri kullanılabilir. Bölümde 200 konu, günlük bölümünde 1000 gün, konu/günde 200 içerik sınırı sessiz veri kesmek yerine açık hata verir. Aynı görsel URL’si iki farklı altyazı/konum için korunur.
- Paketlere özel YouTube bağlantısı uygulamada gizlenir; bu DRM değildir. Erişimi olan biri bağlantıyı paylaşabilir.
- Değişen immutable asset sürümleri: `/assets/admin-preview-policy.mjs?v=3` (`admin-preview.mjs` içinden), `/assets/admin-preview.mjs?v=4`, `/assets/site-new.mjs?v=4`, `/assets/site-new.css?v=6`. Taslak modülü `/assets/edu-author-drafts.mjs?v=1` değişmedi.

## Yerel doğrulama

`node --test tests/*.test.mjs`

`node scripts/preview-edu-studio.mjs`

Yerel sentetik ekranlar: `http://127.0.0.1:4319/?role=admin` ve `?role=reader`. Gerçek hesabı taklit etmez, Supabase’e veya Telegram’a yazmaz; kaydetmeler yalnız bellekteki sahte kayıtlardadır. Hata akışı için `window.syntheticFail = true` kullanılabilir.

Kontrol edilenler: video açıklama/görsel/trick roundtrip, mevcut ücretsiz dersler, JWT ve owner/editor sınırları, şifreleme ve bozuk belge fail-closed, kilitli okuyucu, Ctrl+V görseli, başarısız kayıtta formun korunması, 390/1440 px taşma ve görünüm düzeni. Günlük not yüzeylerinin (ana sayfa, eğitim, menü, stüdyo, istemci varlıkları) geri gelmediği ayrı regresyon testiyle doğrulanır.

Son doğrulama: `node --test "tests/*.test.mjs"` bilinen tek mevcut hatası `tests/mentorship-trades.test.mjs:376` ile birlikte çalıştırılır; bu kaldırma yeni bir hata eklemez. Sentetik tarayıcı testleri kurs stüdyosunun tek çalışma alanı olarak açılmasını, günlük not sekmelerinin/kutusunun bulunmamasını, yönetici bölüm adı düzenlemeyi, başarısız kayıtta taslağın korunmasını, reload sonrası geri açılışı, ikinci kayıtta kopya olmamasını ve 390/1440 px taşma kontrollerini kapsar. Production kontrolü yalnız salt okunur yapılır; gerçek ders, Telegram mesajı veya DB kaydı elle eklenmez.
