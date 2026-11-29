# Ana sayfa dergi düzenleme ve bölüm düzeltmesi

Finding: PEPE yazıları tanınmayan sembol olduğu için makroya düşüyor; ana
sayfa düzenleme düğmesi tam yönetici belgesini yüklemiyordu.
Surface: shared web/mobile; `index.html`, public magazine projection.

Fix:
- PEPE/PEPEUSDT ve altcoin başlıkları gövde içindeki BTC/makro bağlamından
  önce sınıflandırılır. Açık bölüm seçimi her zaman önceliklidir.
- Yazı editörüne Makro/Bitcoin/Altcoinler/Altın/Forex/Alfa Edu bölüm seçimi
  eklenir. `api/edu-shared.mjs` yalnızca izin verilen bölüm değerlerini
  okuyucuya geçirir; yeni endpoint/auth/DB migration yoktur.
- Ana sayfa Düzenle düğmesi tam yönetici belgesini yükler ve aynı editörü
  ana sayfa yuvasında açar. Ekleme, görsel yükleme, silme, kaydetme ve
  okuyucu önizlemesi için tam ekran zorunlu değildir. İkinci editör kopyası
  veya kopya DOM id üretilmez.
- Yalnızca ana sayfa okuyucusunun görselleri büyür: masaüstünde yüzde 50
  görsel sütunu, 72cqh yükseklik üst sınırı; dar ekranda 60cqh.
  `object-fit:contain` korunur. Tam ekran dergi geometrisi değiştirilmez.

Regression tests:
- `tests/magazine-sections.test.mjs`: PEPE, açık bölüm önceliği, geçersiz
  bölümün public projection'dan atılması, eski bölüm sınıflandırmaları.
- `tests/browser/alfa-dergi.browser.mjs`: ana sayfadan yazı ekleme,
  bölüm seçme, kayıt/yeniden okuma, arşiv korunması, PEPE'nin altcoinlerde
  ve makro dışında görünmesi, ana sayfa önizlemesi ve tekrar düzenleme.
- `tests/home-editorial.test.mjs`: büyütmenin ana sayfaya scope edilmesi.
- Mevcut `tests/alfa-dergi.test.mjs` ve `tests/magazine-week.test.mjs`
  extraction sınırları opsiyon alan loadNews imzasına uyarlandı;
  davranış assertion'ları korunur.

Verification:
- `node --test tests/*.test.mjs`: 1307/1307 PASS.
- Dergi browser suite: PASS; 390/768/1024/1440 px, fotoğraf boyut/oran,
  contain, metin genişliği ve overflow DOM assertion'ları.
- Nightly `-MaxAttempts 1`: 49/49 PASS, fail=0, retried=0.
  `.qa-reports/all-20261129-235227`.
- Görseller: `.qa-reports/magazine-home-sections/`.

Risk: Otomatik sınıflandırma sınırlı bir sembol listesi kullanır; bilinmeyen
sembollerde elle bölüm seçilebilir. Ortak HTML ve public projection değiştiği
için iki yüzey de test edildi. Gerçek hesap veya kullanıcı verisiyle test
yapılmadı. Release gate `BLOCKED / NO-GO` değiştirilmedi.
