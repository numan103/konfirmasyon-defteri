# Podcast / YouTube / işlem görselleri

## Bulgular ve düzeltmeler

### Podcast

- Kullanıcının Archive.org `/details/` bağlantısı bir HTML sayfasıydı;
  form yalnızca dosya uzantılı HTTPS ses adresini kabul ediyordu.
- `assets/podcast-model.mjs` yalnızca Archive.org'un sabit metadata
  adresinden dosya bilgisini çözer. Dosya yolu encode edilir; şifreli,
  farklı hostlu, traversal içeren ve 30 MB üzerindeki dosyalar reddedilir.
- `assets/alfa-podcast.mjs` formunda bağlantıdan başlık ve dosya getirme
  düğmesi eklendi. Yayınlama sırasında da Archive sayfası çözümlenir.
- Kullanıcı bölümün kendisinin yayınlanmasını tekrar açıkça istedi.
  `lib/podcast-initial.mjs`, başarılı storage okumasında sadece onay anından
  eski boş belgeyi bu onaylı ilk bölümle doldurur. Bu bir production DB yazısı
  veya hesap taklidi değildir; açıkça onaylanan içeriğin uygulama yayınıdır.
  Mevcut dolu belgeyi değiştirmez; storage arızasını yayın varmış gibi gizlemez.
  Sonraki gerçek publish/unpublish yeni revision oluşturduğu için ilk bölüm
  geri gelmez. Yönetici manage okuması aynı bölüm ve gerçek CAS revision'ı verir.
- Kaynak: Internet Archive.
- İstenen bölüm:
  https://archive.org/details/piyasadaki-firsatlari-gormeyi-engelleyen-zihinsel-filtreler
- Ses:
  https://archive.org/download/piyasadaki-firsatlari-gormeyi-engelleyen-zihinsel-filtreler/Piyasadaki_F%C4%B1rsatlar%C4%B1_G%C3%B6rmeyi_Engelleyen_Zihinsel_Filtreler.m4a
- Anonim salt-okunur doğrulama: HTTP 206, Range 0–31, dosya 17.144.814
  bayt; gerçek Chrome `loadedmetadata`, süre 1406.130794 saniye.
- Harici metadata isteği CORS `*`; kaynağa yeni ses yüklenmedi.

### YouTube

- Canlı `/api/edu-shared?kind=youtube` 503 döndürdü. Yerelden resmi kanal
  RSS'i 200 verdi; Cloudflare upstream arızasının kesin HTTP nedeni görülmedi.
- `lib/youtube-latest.mjs` sabit kanal feed'i başarısızsa aynı kanalın
  resmi uploads playlist feed'ini dener; başka kanal veya kullanıcı URL'si
  kabul etmez.
- İkisi de başarısızsa mevcut cache veya iki resmi feed'den doğrulanmış
  `qumplVPTFuA` videosu `stale:true` ve `verifiedAt` ile döner.
- `assets/member-video.mjs` bu durumda “SON DOĞRULANAN VİDEO” ve upstream
  erişilemiyor açıklaması gösterir; güncel sorgu başarılıymış gibi davranmaz.
  Stale durumda odak/visibility tetikleyicisi en erken bir dakika sonra
  güncel metadata'yı yeniden deneyebilir.
- Risk: iki resmi feed de uzun süre engellenirse fallback otomatik olarak
  yeni yüklemeyi keşfedemez; sabit kayıt o zaman “son video” değildir.
  Etiket bu farkı açıkça belirtir.

### İşlem kanalı görselleri

- `lib/mentorship-trades.mjs` fotoğrafları `res.end(Buffer)` ile dönüyordu.
  `functions/api/ai.js` adaptörü bu baytları `String(data)` yaparak UTF-8
  replacement karakterleriyle bozuyordu; image/jpeg header'ı bunu kurtarmıyordu.
- Aynı bozulma deterministik adapter testinde üretildi. `end()` artık
  ArrayBuffer/typed-array verisini byte-preserving `send()` yoluna geçirir.
- Auth, premium ve anonim resim erişim sınırları değiştirilmedi.

## Dosyalar / regresyon

- `assets/podcast-model.mjs`, `assets/alfa-podcast.mjs`
- `assets/member-video.mjs`, `lib/youtube-latest.mjs`
- `functions/api/ai.js`, `index.html` (asset sürümleri)
- `lib/podcast-initial.mjs`, `lib/podcast.mjs`
- `tests/podcast-archive.test.mjs`
- `tests/podcast-initial.test.mjs`, `tests/podcast.test.mjs`
- `tests/member-media.test.mjs`, `tests/cloudflare-wrappers.test.mjs`
- `tests/browser/podcast.browser.mjs`
- `tests/browser/member-media.browser.mjs`
- Bu rapor.

## Testler ve risk

- Full unit: 1316/1316 PASS.
- Podcast browser: PASS; anonim API fixture'ıyla kaynak çözme, başlık,
  süre, yayınlama ve ilk bölüm hazır formu.
- Member media browser: PASS; ücretsiz üye, anonim görünürlük, logout,
  mobile ve açık stale etiketleri.
- Mentorship trades browser: PASS; authenticated images, mobile, logout.
- Shared code: adaptör birden fazla API modunu taşır; web ve mobil yüzey
  için final nightly koşusu ayrıca doğrulanmalıdır.
- Gerçek yönetici hesabı kullanılmadı; production DB yazısı yapılmadı.
  İlk bölüm yalnızca kod deployment'ı yapılınca okuyucuya görünür olur.
  Production smoke otomatik çalıştırılmadı.
- Release-readiness gate `BLOCKED / NO-GO` değiştirilmedi.
