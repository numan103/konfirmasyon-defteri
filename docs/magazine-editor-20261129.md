# Dergi editörü — 29 Kasım 2026

## Kapsam ve durum

Geliştirme ve yerel QA tamamlandı. Kullanıcı production yayını için açık
onay verdi; yayın hedefi `alfa-traders` / `main` / `https://alfa-trader.com`.
Yayın öncesi rollback deployment: `1252c69b-735e-41d3-af13-507156360f21`
(`92067bf`). Gerçek deployment sonucu ayrıca yayın raporuna kaydedilir.
Release-readiness gate değiştirilmedi: `BLOCKED / NO-GO`.
Telegram konu bağlantılarından geçmiş içerik aktarımı **tamamlanmadı**.
Verilen `/alfatraderspublic/4` ve `/alfakasim/977` bağlantıları konu
kökü/service message döndürüyor; okunamayan içerik varsayılarak eklenmedi.

## Bulgular

- Supabase upsert yanıtındaki `error` göz ardı ediliyor, hatalar sessizce
  yutuluyordu. Kayıtlar sıraya alınıyor; hata gösteriliyor ve başarılı yazım
  yeniden okunup içerikle karşılaştırılmadan başarılı sayılmıyor.
- `renderNews()` düzenlenebilir tam belgeye haftalık filtre uygulayarak eski
  yazıları ve bazı güncellemeleri sonraki kayıtta kaybettirebiliyordu.
  Haftalık filtre yalnızca okuyucu kopyasına uygulanıyor.
- Büyük data-URI görseller public okuyucunun 500.000 karakter sınırını
  aşıyordu. Dosya yüklemede sınırın üstündeki görseller boyutlandırılıp
  JPEG olarak kodlanıyor; dosya okuma hataları bildiriliyor.
- Telegram görselinin yalnızca `images` alanından silinmesi kalıcı
  `photoIds` üzerinden tekrar görünmesine yol açıyordu. İkisi birlikte siliniyor.

## Kontroller

Dergi sayfasında yöneticiye görünür:

- Yazı/görsel ekle; dosya seç, sürükle-bırak ve Ctrl+V.
- Başlık/metin/kategori/analist düzenle; yazı ve görsel sil.
- Mevcut hafta ortası güncelleme editörü.
- Kaydet/yeniden dene, doğrulanmış kayıt durumu, okuyucu önizlemesi.
- Hesaba özel cihaz yedeğini açık onayla editöre geri alma.
- Pazar 19:00–21:00 TSİ yayın düzeni açıklaması; saat kilidi yok.

Tam yönetici belgesi okunmadıysa public kopyanın tam veriyi ezmesine izin
verilmez. Cihaz yedeği sunucuda ayrı bir yayınlanmamış taslak sistemi değildir;
mevcut otomatik kayıt davranışı devam eder. Ayrı zamanlanmış yayın eklenmedi.

## Dosyalar

- `index.html`
- `tests/magazine-editor-save.test.mjs`
- `tests/browser/alfa-dergi.browser.mjs`
- Bu rapor.

## Doğrulama

- `node --test tests/*.test.mjs`: **1300/1300 PASS**.
- `node tests/browser/alfa-dergi.browser.mjs --url=http://127.0.0.1:4199 --playwright=C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs --shots=.qa-reports/magazine-editor-20261129`: **PASS**.
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:4199 -MaxAttempts 1`:
  **49/49 PASS**, retry **0**. Rapor `.qa-reports/all-20261129-231317`.
- Browser kontratı: anonim member/premium/admin fixture; 390, 768, 1024,
  1440 px; light/dark; dosya seçimi, paste, büyük görsel boyutlandırma,
  tekrar veri yükleme sonrası başlık/görseller/güncelleme korunması,
  arşivin korunması, kayıt hatası ve tekrar deneme.

## Risk ve sınırlar

Ortak `index.html` değiştiği için web ve mobil yüzey etkilenir; her ikisinin
nightly testleri geçti. Backend/API/auth/DB şeması değiştirilmedi.
Gerçek hesap, credential veya production yazması kullanılmadı. Sunucu kayıt
testi anonim Supabase fixture'ı ile yapıldı; canlı yönetici RLS izinlerinin
uçtan uca doğrulandığı iddia edilmiyor. Başka cihaz/Telegram yazıcısıyla aynı
anda belge düzenleme için yeni bir çatışma çözüm protokolü eklenmedi.
Görsel küçültme JPEG dönüşümünde şeffaflığı beyaz zemine çevirir ve büyük
hareketli GIF'i sabit kareye dönüştürebilir.
