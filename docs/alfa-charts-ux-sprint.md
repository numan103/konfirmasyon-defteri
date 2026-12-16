# Alfa Charts · Kullanılabilirlik ve model devir planı

16 Aralık 2026 · İlk taban `9980637` · **A0–A2 tamamlandı. A3 ve A4 için öncelikli düzeltmeler uygulandı.**

### Astra devir notu · çizim ve saat turu (taban `86feab9`)

- `tests/browser/alfa-swing-tools.browser.mjs` aşağıdaki denetimle aynı `--url`, `--playwright` ve `--shots` parametrelerini kullanır. 1440/1024 ve 390/844 boyutlarında sentetik mumlarda kutu ve Fibonacci uçları üst/alt fitillerle karşılaştırılır. Seans isimleri, favori sırası, panel sürgüsü, İstanbul varsayılanı, özel saat tercihi, ileri saatler, haber boyutu ve Fib not/ayar kalıcılığı da kapsanır.
- Artık sol favoriler listesi Fibonacci dahil kayıtlı sırayı gösterir, sürükleme ve Alt+ok ile sıralanır. Yeni listede kutu da vardır. Seanslar sol saat simgesinden erişilebilir. Telefon Fibonacci ayarları da seviyeleri tek tek düzenleyen pencereyi açar. Şablonlar küreseldir. Saat tercihi yoksa her yüzey İstanbul kullanır. Bunlar eski test beklentilerini değiştirir.
- Sırada: A3'te %125 yakınlaştırma ve klavye, A4'te gerçek cihazda dokunma ve yön değişimi. Genel gece paketi yeşil değil. Son geniş çizim koşusunda Fibonacci kontrolleri geçti; pozisyon `rect.drawing-area` köşe yarıçapı kontrolü `null !== '12'` verdi.

Amaç: Kullanıcı bir aracı bulabilsin, aktif olduğunu anlasın, grafiği yanlışlıkla oynatmadan kullanabilsin, yaptığı değişikliği geri alabilsin ve tekrar açtığında aynı sonucu bulsun.

## A0 — Astra: ölçüm

Yerel uygulama, Chrome, anonim profil, sentetik 1 saatlik mumlar. Telefonlar dokunmatik emülasyon. Gerçek cihaz, canlı akış, hesaplar arası kayıt ve emir işlemleri bu ölçümün kapsamı dışında.

```powershell
node tests/browser/alfa-controls-audit.browser.mjs --url=http://127.0.0.1:8788 --playwright=C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs
node --test tests/alfa-drawings.test.mjs tests/alfa-drawing-selection.test.mjs
```

`.qa-reports/controls/<genişlik>.json` ilk ekranın düğme envanteridir: kimlik, ad, x/y/genişlik/yükseklik, devre dışı durumu, merkez vuruşu, üstteki öğe. Aynı dizinde başlangıç, çizim ve mobil seçim ekranı PNG'leri var. Merkez testi eylemi çalıştırmaz. Kapalı çekmeceler, yatay kaydırılan alanlar ve gizli yerel seçim kutuları ham listede bulunabilir. Dinamik menüler ayrıca açılarak sınanmalı.

| Görünüm | Merkezine erişilen etkin kontrol | Küçük hedef* | Fırça: dokun, çiz, aktif kal |
|---|---:|---:|---|
| 1440×900 | 98 | 9 | geçti; sağ tık, geri al ve yinele geçti |
| 1024×768 | 86 | 9 | geçti; sağ tık, geri al ve yinele geçti |
| 390×844 | 14 | 1 | geçti; gerçek dokunma olaylarıyla emülasyon |
| 844×390 | 14 | 2 | geçti; araç listesi kaydırılarak erişildi |

*İnceleme eşiği: masaüstü 24, telefon 44 CSS pikselden kısa kenar. Bu bir kullanım önceliği; erişilebilirlik sertifikası değil. Çizim ve seçim testleri 28/28. Betiğin `PASS brush` satırı kısa hareketleri kapsar; `brand overlap` ve `long brush probe` ayrı tanı çıktılarıdır.

### Kanıtlı bulgular ve sıradaki kabul testleri

| İş | Gözlem ve etkisi | Bitti ölçütü |
|---|---|---|
| A1 · P0 | 1440 ve 1024'te alt 1G, 5G, 1A merkezleri `#chart-brand-bl` bağlantısına denk geliyor. Aralık yerine ana sayfa açılabilir. | `alfa-charts.html` alt aralık satırı ile marka ayrı yer kaplasın. Logo açık ve tıklanabilir kalsın. Beş kısayolun tamamında gerçek tıkla görünür aralığı ve URL'de grafikte kalındığını kontrol et. İzleme panelini kapatıp ve genişletip tekrarla. |
| A2 · P0 | 2.100 sentetik hareket sonunda 2.000 nokta ve `startPreserved:false`. `assets/alfa-drawings.mjs` içindeki `shift()` çizginin başını atıyor. Model 2.000 üzerini reddediyor. | Sınırı artırmadan ilk/son noktaları ve keskin dönüşleri koruyarak ara noktaları seyrelt. 1.999/2.000/2.001/10.000 örnekli çizgide, yakınlaştırma, geri al/yinele ve yeniden yüklemede kontrol et. Önce mevcut tanı çıktısını başarısız regresyon testine çevir. |
| A3 · P1 | 1024'te ilk görünümde grafik türünün merkezinde `lab-menu`, zaman dilimi açılır düğmesinde `indicators-manage` var. Yatay kaydırma sonrası erişim ayrıca sınanmalı. | Sembol, periyot, grafik türü, indikatör hep keşfedilebilir olsun. Dar alanda ikincil işlemleri adlandırılmış taşma menüsüne taşı. 1024/1280/1440, %125 yakınlaştırma ve Tab ile dene. |
| A4 · P1 | 844×390'da fırça düğmesi 42×44; iki mobil görünümde gösterge katlama 32×24. Yatay araç tabakasında ilk anda tek tam kart satırı görünüyor. | Görsel simgeyi büyütmeden 44×44 dokunma alanı; menü, fiyat ve parite seçimini engellemesin. Yatayda arama ve son kategoriye erişim, kaydırma ve kapatmayı test et. |
| B1 · P1 | Masaüstü hacim işlemleri 20×20, gösterge katlama 28×20, sıralama başlıkları 14 px yüksek. 390'da Hacim etiketi kısalıyor. | Tıklama alanını genişlet; gizle/küçült/kaldır ayrı isimlerle erişilsin. Dar görünümde tam adı öğrenmek mümkün olsun. Karşılık gelen panel dışındaki seriler değişmesin. |

## Ortak davranış kararı

1. **Komut** (geri al, kopyala) bir kez çalışır. **Anahtar** (göz, kilit) durumu yansıtır. **Seçici** (periyot, grafik türü) mevcut değeri gösterir. **Araç** (fırça, trend) kullanıcı hareketi bekler. **Menü** açılması tek başına çizim yapmaz.
2. Araç seçildi → başlangıç bekliyor → önizleme → tamamlandı → seçili nesne. İptal taslağı siler; kayıtlı nesneyi değiştirmez. Her tamamlanmış hareket tek geri alma adımıdır. Fırça açık kalır, tek dokunuş iz bırakmaz. Diğer çizimler tamamlanınca imlece döner.
3. Aynı komut sol şerit, favori, telefon ve kısayoldan aynı sonucu üretir. Seçili, odaklı ve devre dışı durumları ayırt edilir. Esc önce açık katmanı kapatır. Metin yazarken grafik kısayolu çalışmaz. Telefonda sağ tık gerektiren işlem olmaz.
4. Kaydetmeden önce kapsamı belirle: görünüm ve indikatörler çalışma alanına; çizimler sembol ve ilgili bölmeye; favori ve şablonlar genel tercihlere aittir. Eşitleme varsayılan kapalıdır.

### Araç bazında kontrol listesi — A2 sonrası, aksi belirtilmedikçe bekliyor

| Araç | Kullanıcı hareketi | Kontrol edilecek risk |
|---|---|---|
| İmleç | boşlukta sürükle, nesneye tıkla | kaydırma ile seçimi ayır; çift tık ayarları yanlışlıkla silmesin |
| Yatay | fiyat seç, dikey taşı | etiket ve OHLC mıknatısı aynı fiyatı göstersin |
| Dikey | zaman seç, yatay taşı | periyot değişiminde zaman kaymasın |
| Trend | iki uç yerleştir | uç ve gövde taşıma ayrışsın; ikinci noktada iptal |
| Işın | başlangıç ve yön | sağa/sola uzantıda isabet alanı çizgiyle örtüşsün |
| Ok | iki nokta | yön değişince ok ucu doğru uçta kalsın |
| Dikdörtgen | karşı köşeler | ters çizim, köşe geçişi, metin ve görünürlük |
| Fibonacci | düşükten yükseğe ve tersine | seviyeler ve etiketler ters çevirmede tutarlı |
| Fırça | serbest sürükle | kısa hareket geçti; uzun hareket A2; iki parmak, ekran dışına çıkış ve kesinti bekliyor |
| Metin | konum ve içerik | boş kayıt, Türkçe karakter, Enter/Esc ve mobil klavye |
| Etiket | işaret ve yazı | kenarda kırpılma; metin değişirken nesne sabit |
| Long | giriş/hedef/stop | hedef üstte, stop altta; kutu ölçüleri ve canlı yüzde |
| Short | giriş/hedef/stop | yön ve kâr rengi ters; sıfır riskte geçersiz oran gösterme |
| Cetvel | iki konum | ters yönde işaret, yüzde, mum sayısı ve süre |
| Sabit hacim profili | aralık seç | tahmini dağılım, POC/VAH/VAL, boş hacim ve dar aralık |
| Sabitlenmiş VWAP | tek mum seç | başlangıçtan önce çizgi yok; genel VWAP ile karışmasın |
| Silgi | nesneye dokun | kilitli nesne korunur; yanlış silme geri alınabilir |

### Diğer ekranlar — test kuyruğu, doğrulanmış hata listesi değildir

| Paket | Tek tek denenmesi gereken işlemler | Başarı ölçütü |
|---|---|---|
| A5 Çizim yönetimi | yıldız ekle/çıkar, çubuğu taşı/sıfırla, mıknatıs 0/1/2, göz, kilit, nesne ağacı, çoğalt, şablon, toplu taşı/sil | tüm yüzeyler aynı seçim; gerçek sürüklemede OHLC yakalama, fırçada serbestlik; kilit ve geçmiş korunur |
| A6 Grafik | sembol ara, periyot değiştir, tür seç, özel tarih, saat dilimi, log/otomatik ölçek, yakınlaş/uzaklaş, sıfırla | URL, mumlar, eksen ve başlık aynı piyasa ve dönemi gösterir |
| A7 Çoklu | bölme ekle, odak değiştir, boyutlandır, düzen kaydet, eşitlemeyi tek tek aç | işlem yalnız hedef bölmeye gider; bağımsız belgeler kaybolmaz |
| B2 İzleme | liste ekle, sembol ekle/sil, sırala, sürükle, genişlik ayarla | üçüncü tık özel sırayı getirir; silme ve taşıma grafiği değiştirmez |
| B3 Çalışmalar | indikatör ekle/düzenle, alt panel gizle/geri getir, seans kutusu, haber balonu | ayarlar korunur, zaman etiketleri okunur, panel yüksekliği geri gelir |
| B4 Yan panel | alarm oluştur/duraklat/kaldır, bildirim kapat, veri penceresi, betik editörü | yerel kapsam anlaşılır; tek açık panel; hatada yazılan kod kaybolmaz |
| A8 Geçmiş | replay başlat, adımla, hız/periyot değiştir, durdur, simülasyon günlüğü | gelecek veri sızmaz; saat ve günlük korunur; canlı moda dönüş net |
| B5 Paylaşım | PNG, pano, fotoğraf bağlantısı, iptal, izin reddi | çizim ve marka doğru, tutamaç yok; başarısız yükleme başarı gibi görünmez |
| B6 Yardımcılar | hesap, tema, kısayollar, ayarlar, checklist, hesaplayıcı, işlem araçları | odağı geri ver; değişiklik/iptal ayrımı ve geçersiz girdi görünür |
| A9 Mobil | parite kaydır/sonra dokun, periyot, uzun bas, iki parmak, FAB taşı, sayfa kapat, yön değiştir | önizleme tek başına piyasa değiştirmez; çizim ve kaydırma çatışmaz |
| A10 Dayanıklılık | çevrimdışı aç, gecikmeli cevap, tekrar bağlan, kota dolu, yeniden yükle | eski veri canlı gibi sunulmaz; kayıt hatası görünür, son sağlam belge korunur |

## Model ve sıra

Bu dağılım risk ve doğrulama maliyetine göre öneridir. Her geçişte yalnız bir iş seç. Bir modelin kotası dolduğunda bağımsız pakete geç; yarım kalan ortak dosyayı ikinci kez düzenleme.

| Sıra | Sorumlu | Çıktı ve sınır |
|---|---|---|
| 1 | Astra `openai/gpt-6.3-astra` | A0 ölçüm ✓ → A1 → A2 → A3/A4. Önce yanlış yönlendirme ve çizim kaybı. Her düzeltmeye önce başarısız test, sonra masaüstü + mobil kanıt ve önizleme. |
| 2 | ChatGPT ile tasarım incelemesi; oturum içi alternatif `openai/gpt-6.2-sol` | A3/A4 ekranlarını incele; başlangıç ve uzman akışını karşılaştır. Hangi düğme kalıcı, hangisi taşmada, hangi ipucu gerekli? B1–B6 için kısa Türkçe etiket ve durum tablosu üret. |
| 3 | Free Router `openrouter/openrouter/free` | JSON envanterinden eksik ad, yinelenen komut, küçük hedef ve test boşluklarını raporla. B2–B6 için girdi/eylem/beklenen sonuç yaz. Bağımsız, metin tabanlı işler; ürün koduna dokunma. |
| 4 | Big Pickle `opencode/big-pickle` | Onaylanmış B1 ve ardından B2–B6'dan tek küçük iş: aria etiketi, ipucu, odak dönüşü, sınırlandırılmış CSS veya tek regresyon testi. Çizim matematiği ve kayıt katmanı Astra'da. |
| 5 | Astra | A5–A10, ortak dosyalar, diğer modellerin değişiklik incelemesi, web/mobil/gece testleri ve tam test paketi. Önizlemede tekrar ölç. |

**Devir satırı:** `İş | son commit | değişen dosya | yeniden üretim | test sonucu | kalan risk | sıradaki tek adım`. Modeli `/models` ile değiştirince şu komutla devam et:

> `docs/alfa-charts-ux-sprint.md` ve proje kurallarını oku. Bu modelin sıradaki açık işini al. Önce mevcut durumu yeniden üret, yalnız o işi tamamla, kanıtı ve devir satırını güncelle.

`A1–A2 | taban 2a96c87 | alfa-charts.css, alfa-charts.mjs, alfa-drawings.mjs | yukarıdaki tarayıcı testi | 2 masaüstü × 3 panel durumu × 5 aralık geçti, logo çakışması 0. Fırça 2.100 harekette 1.601 nokta, başlangıç ve yeniden yükleme korundu. 2 telefon emülasyonunda kısa fırça geçti. | Genel gece paketi henüz yeşil değil; 28 tarayıcı paketi araştırılmalı. | A3: 1024 üst çubuğun grafik türü ve periyot erişimi.`
