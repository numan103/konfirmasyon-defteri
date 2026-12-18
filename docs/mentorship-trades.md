# Telegram Mentorship → İşlem Kanalı

Kaynaklar: `alfakasim` forum başlığı `6` ve `alfatraderspublic` forum başlığı
`4`; yazar ikisinde de `traderahmetd`. Public kanal yalnızca açık R içeren
sonuç mesajları için kullanılır; sohbet ve grafik paylaşımları akışa girmez.
`TG_MENTOR_TRADE_AUTHOR_ID` isteğe bağlı olarak yazarın sayısal Telegram ID'sini
sabitler. İsim benzerliği yeterli değildir; anonim yönetici, forward ve diğer
üyeler yok sayılır.

## Akış

Mevcut Telegram webhook'u, `message` ve `edited_message` içinde **tam satır**
`BTC +2.3R`, `GOLD -1R`, `NZDCAD +2,8r` sonuçlarını okur.
Hedef/plandaki R gerçekleşmiş sonuç sayılmaz; belirsiz ifadeler aktarılmaz.
Yalnızca kaynak/yazar/başlık eşleşirse özel akışa yazılır.
Webhook secret doğrulaması zorunludur. Veritabanı hatası 503 döner ve Telegram
tekrar deneyebilir; eski bellek-içi dedupe bu adımı atlatmaz.

Yanıt verilen ilk mesajdaki metin/fotoğraf ve sonuç mesajının fotoğrafı alınır.
Tek fotoğraf çok sembollü özetin tüm işlemlerine tahminen bağlanmaz: eşleşmeyen
satırlar **teyit bekliyor** görünür. Giriş, stop, yön, kâr tutarı veya performans
özeti uydurulmaz. Fotoğraftaki R OCR ile tahmin edilmez.
Bu sürüm doğrudan ilk işleme yanıtları eşleştirir; daha karmaşık webhook yanıt
zincirlerini otomatik olarak birleştirdiğini iddia etmez.
Tek satırlık bir sonuç yanıt vermeden yalnızca parite adıyla gelirse, aynı
paritenin **en yakın önceki görselli paylaşımı** (en fazla 21 gün geriye) "önce"
grafiği olarak bağlanır. Farklı parite, daha yeni mesaj, başka sonuca bağlanmış
grafik ve çok sembollü özet bu otomatik eşleşmenin dışındadır; bu durumlarda
sonuç teyit beklemeye devam eder.

Bir kaynak ilk-mesaj/sembol için deterministik ID + CAS kullanılır.
Tekrar gelen teslimatlar yeni sonuç eklemez; daha yeni açık R düzeltmesi sonucu
değiştirir, R'leri toplamaz. Metinden kaldırılan sonuç edited_message ile geri
çekilir. Telegram silme olayı Bot API'den gelmediği için silme otomatik izlenmez.
Düzenleme taraması 1000 kayıt sınırını aşarsa sessiz yanlışlık yerine hata verir.

## Site ve gizlilik

`?page=alfatrading` içinde **Trader Ahmet · İşlem Sonuçları** alanı.
`/api/ai?mentorTrades=1`: GET liste / `&image=<id>&index=0|1` fotoğraf.
Özel tam liste ve orijinal fotoğraf, her istekte doğrulanmış site_access üyeliği
veya admin gerektirir. Free üyeye yalnızca aşağıdaki güvenli sonuç projeksiyonu
verilir. Eksik tablo/erişim hatası özel içerik için kapalı sonuçlanır.
SITE_ACCESS_OPEN ve eski "tablo yoksa ref" varsayımı bu özel akışı açmaz.

`edu_shared` satırları `mentortrade_<sha256>` ve AES-256-GCM + ID AAD.
Anahtar `MENTOR_TRADES_SECRET` veya servis anahtarından türetilir; yerel fallback
yoktur. Ham kayıtlar, Telegram dosya ID'leri ve tarihsel JPEG'ler şifreli saklanır.
Liste cevapları dosya ID'si/verisini içermez. Fotoğraf API'si bot token'ını veya
Telegram dosya URL'sini tarayıcıya vermez; kimlik doğrulamalı byte proxy kullanır.
Fotoğraflar en fazla 2MB, JPEG/PNG/WebP. Görsel hatası açıkça gösterilir.
Yanıtlar private/no-store; istemci logout/navigasyonda DOM'u ve Blob URL'lerini
temizler. Public feed, OG, portföy, CRM, gelir veya kişisel günlüğe kopyalanmaz.
Yeni SQL/DDL gerekmez.

## Kurulum / geçmiş

Yönetici POST `{op:"connect"}` botun gerçek grup üyeliğini/okuma iznini kontrol
eder. Webhook başka URL'ye bağlıysa değiştirmez. Mevcut callback ve üyelik
güncellemeleri korunur, düzenlemeler eklenir; bekleyen mesajlar düşürülmez.

Yönetici POST `{op:"import",ids:[946]}` geçmiş mesajları Telegram'ın yayınladığı
widget'tan sunucuda yeniden okur. Exact yazar + en fazla 6 adımda başlık 6'ya
ulaşan yanıt zinciri gerekir. Public kanal için `{op:"import",source:"public",ids:[2491]}`
kullanılır; burada başlık 4, yazar gene `traderahmetd`'tir. Public tarafında
`gold -1r`, `GOLD +1.26R` ve `+GOLD 1R` biçimindeki açık R satırları alınır;
boş bir `-1r` yalnızca doğrulanmış yanıtın metninde parite varsa eşleştirilir.
Haftalık özet/performans mesajları, koşullu "yazmak vardı" cümleleri ve paritesi
doğrulanamayan yanıtlar alınmaz. İstemciden metin/görsel kabul edilmez. Geçmiş
grafikleri yalnızca allowlist cdn*.telesco.pe adresinden indirilip şifreli
saklanır. Telegram tarafından erişilemeyen mesajlar içe aktarılmış sayılmaz.

19 Kasım kurulumu: verilen örneğe kadar 9–18 Kasım aralığı tarandı. Aynı ilk
işleme ait sonuç düzeltmesi birleştirilerek 9 ayrı kayıt / 18 görsel aktarıldı;
4 kayıt önceki takvim haftasından, 5 kayıt bu haftadan. Başlık 49'a bağlı ETH
sonucu başlık 6 kapsamında olmadığı için aktarılmadı. Tam Telegram arşivinin
eksiksiz tarandığı iddia edilmez; erişilebilen ve kesin biçimde ayrıştırılan
mesajlar kullanılır.

Kurulumda kullanılan geçici, 30 dakika sınırlı içe aktarım yetkisi kaldırıldı.
Kalıcı sürümde ayrı kurulum anahtarı yolu yoktur; yönetim yalnızca admin JWT.

## Kategoriler, erişim ve sonuç eğrisi

- Yeni, bu başlıktaki yazar mesajları da aktarılır: açık `bias` / `#bias` yön
  görüşü; `long`, `short`, `entry`, `girdik` veya `#islem` işlem; aksi gönderi.
  Belirsiz fotoğraflardan yön/sonuç çıkarılmaz. Komut ve forward aktarılmaz.
- Tam R satırı Sonuç kategorisindedir. Sonuçlanan kaydın ilk paylaşımı, aktif
  işlem/gönderi listesinde tekrar gösterilmez. Sembol/R satırları açıklamadan
  temizlenir, gerçek açıklamalar korunur. Tek sonuçta R tek yerde görünür.
- Premium: işlem, bias, gönderi, açıklama, kaynak ve kimlik doğrulamalı fotoğraf.
- Kayıtlı ücretsiz: teyitli sonuçların opak ID/sembol/R/tarih allowlist'i; çift
  görselli sonuçlarda before/after, yanıtsız tek sembollü sonuçlarda yalnızca
  "sonra" görseli ve `needsReview` bayrağı. Bu bayraklı kayıt performans eğrisine
  girmez. Açık işlemler, notlar ve Telegram linkleri verilmez; görseller yalnızca
  allowlist'teki sonuç ID'leri için kimlik doğrulamalı, aynı kökenli proxy ile
  gelir. Ham dosya ID'si, kaynak mesajı veya medya verisi tarayıcıya çıkmaz.
- Giriş sayfasının sağındaki İşlemler sekmesi ve üye ana sayfası tüm geçmişin
  günlük kümülatif R eğrisini gösterir: başlangıç 0R, tüm aktarılan teyitli
  sonuçlar, negatif/0R dahil. Trader Ahmet işlem akışında ise liste ve eğri
  **ay bazlıdır**: varsayılan görünüm içinde bulunulan aydır (Europe/Istanbul)
  ve eğri o ayın başında 0R'dan başlar. Ay seçici üstte önceki ayları ve
  "Tüm geçmiş"i sunar; geçmiş ayın işlemleri kanıt/arşiv olarak aynen görünür,
  eğrinin altında tüm zamanlar kümülatif R ayrıca yazılır. Hiçbir kayıt ay
  değişiminde silinmez. Günlük kapanış eğrisidir, gün içi drawdown iddiası
  değildir. Kayıt sayısı ve veri dönemi görünür; tam geçmiş/bağımsız
  doğrulanmış getiri iddia edilmez. R etiketleri en fazla bir ondalık gösterir;
  `1.001` gibi kayan nokta artıkları `+1R` olur.
- Anonim ziyaretçi yalnızca toplu günlük eğriyi görür; sembol bazlı sonuçlar
  kayıt gerektirir. Bias ve aktif işlem ayrıntıları girişte gösterilmez.

`?summary=1` anonim toplu eğri (tüm zamanlar); `?results=1` kayıtlı üyeye
güvenli sonuç listesi. Liste API'si `month=YYYY-MM|all` alır; parametre yoksa
içinde bulunulan ay seçilir, geçersiz değer `invalid_month` ile 400 döner.
Cevap `month`, kullanılabilir ayların `months` listesini, seçili ayın
kümülatif `summary` özetini ve `allTimeSummary` tüm zamanlar özetini içerir.
Ana sayfa önizlemesi sonuçları bilinçli olarak `month=all` ile ister.
Tam liste API'si (`access:'member'`) yalnızca yöneticiye ve Breakout/Propr'dan
10K ve üzeri fonu onaylanmış (`verified` CRM kaydı) üyeye açılır. Diğer kayıtlı
üyeler `access:'daily'` ile yalnızca en güncel tek işlemi görür; ay, kategori,
arama ve sayfa parametreleri bu sınırı aşamaz. `?results=1` projeksiyonu herkes
için ayrı sonuç kanıtı olarak kalır.
`?image=<id>&index=0|1` fonsuz üyede yalnızca public allowlist'teki sonuçlar
ve günlük tekil işlemin kendisi için açılır. Teyitli çiftte index 1 "önce",
index 0 "sonra"dır. Yanıtsız tek görselli kayıtta yalnızca index 0 (sonra)
açılır ve kart "teyit bekliyor" der; "önce" slotu kapalıdır. Açık işlem/bias ve
ham medya sunucuda fon doğrulamasına bağlı kalmaya devam eder.

Metadata `mentormeta_<hash>` satırlarında AES-GCM şifrelidir; fotoğraf byte'ı ve
dosya ID'si içermez. Liste/filtreler bu küçük metadata'yı okur. Eski kayıtlar ilk
özet/listede bir kez metadata'ya geçirilir; yeni yazılar her iki kaydı günceller.
Sonuç projeksiyonu da şifreli `mentor_results_public` satırında tutulur; API
allowlist'i dışında alan yayımlamaz. CAS ve webhook retry projeksiyon hatalarını
sessiz başarı saymaz. 1000 kayıt sınırında eksik veri yerine hata verir.

Fotoğraflar görünür olunca, en fazla iki paralel istekte yüklenir. İlk işlem
fotoğrafı açılır bölümde bekler; tıklanan grafik büyütülür. Çıkış, seviye
düşürme ve navigasyonda özel DOM ve Blob URL'leri temizlenir. Eğri/landing
istekleri birleştirilir, 60 saniye içi tekrar istek yapılmaz; arka plan poll yok.
