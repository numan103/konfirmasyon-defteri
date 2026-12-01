# Eğitim paket farkı production yayını

- Yetki: kullanıcı “al bakalım” dedi (100/350 paket farkı değişikliğini yayına al).
- Hedef: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- Yayınlanan commit: `5acf85d734b0f5889d4cca90045e22d73b64f1d0`.
- Deployment: `3ba83f59-c929-420e-a1e3-72681f7a729d`.
- Sabit URL: https://3ba83f59.alfa-traders.pages.dev.
- Rollback: `59c069a2-5864-4ffb-a706-bde6f10c91a7`,
  kaynak `9e709fd`.
- Rollback URL: https://59c069a2.alfa-traders.pages.dev.

## Kapsam

`assets/edu-plans.mjs`, `assets/edu-simple.css`, `index.html`:
$100 ve $350 paketleri aynı ağırlıkta görünüyordu ve $350'nin ne eklediği
okunamıyordu. Her karta program türü etiketi, hedef kitle satırı ve
**Neler dahil?** listesi eklendi. Coaching listesi **Mentorship içeriğinin
tamamı** ile başlıyor; ardından 3 ay boyunca haftada 2 birebir ders, kişisel
strateji/risk/psikoloji çalışması ve kendi işlemlerinin değerlendirilmesi
geliyor. Mentorship tarafında 1 ay boyunca 4 canlı grup dersi ve işlem grubu
var; birebir ders yok.

`#education-paid` altına **Fark tek bakışta** karşılaştırma tablosu eklendi:
video eğitim, birebir ders, kişisel işlem değerlendirmesi, süre, minimum
hesap ve odak. Tablo mobilde satır satır yığılıyor; 390px'te yatay taşma yok.
Ana sayfadaki eğitim mini kartı da aynı ayrımı yansıtıyor
(“Mentorship’ın tamamı + 3 ay · haftada 2 birebir ders”).

Yeni ders sayısı veya kazanç garantisi uydurulmadı; süre ve adetler mevcut
1 ay/4 ders ve 3 ay × haftada 2 ders sözleşmesinden türetildi. Eski
50/99/250 USD kayıtları ve ders hakları değişmedi.

Sürüm anahtarları: `edu-plans.mjs?v=13`, `edu-simple.css?v=3`.

İlgili regresyon testleri `3f3bffd` içinde; ayrıntılı bulgu kaydı
`docs/education-simple-members-qa-20261201.md` içindeki
“Takip: 100/350 paket farkı” bölümünde.

## İzolasyon

Temiz `git archive` export'undan deploy edildi:
`C:\Users\Pc\AppData\Local\Temp\opencode\education-diff-5acf85d`.
`.env`, `.session-claim`, `artifacts/`, `.qa-reports/` export'ta yok.
Git push/merge, staging yayını, DB migration, gerçek hesap/ödeme yazımı,
Telegram gönderimi veya notifier/bias workflow aktivasyonu yapılmadı.
Production smoke wrapper çalıştırılmadı.

## Verification

- Unit: **1367/1367 PASS**.
- Yayın sonrası tam nightly: **49/51 PASS, fail=2, retried=2**
  (`.qa-reports/all-20261201-221253`). Kalan iki hata önceden bilinen mobil
  hatalardır: `alfa-mobile-controls-fixes` (44px hedef) ve
  `alfa-drawing-experience` (eksik `undo`). Bu yayında bu iki davranış
  değiştirilmedi.
- Yerel browser (yayın öncesi): `education-simple`, `edu-plans`,
  `member-education`, `alfa-ui-f0`, `alfa-ui-rollout-p2`,
  `alfa-ui-rollout-p5`, `alfa-ui-refactor-v2`, `content-workspace`,
  `education-crm` PASS.
- Deployment listesi **Production / main / 5acf85d** kaydını doğruladı.
- Canlı SHA-256: **3/3 MATCH** — `index.html` (kök `/` üzerinden),
  `assets/edu-plans.mjs?v=13`, `assets/edu-simple.css?v=3`.
- Canlı sentetik browser testleri (gerçek hesap/ödeme yok):
  - `education-simple.browser.mjs`: PASS; iki paket, ücretsiz dersler,
    owner-only Influencer, üye Charts, doğrudan portföy, karşılaştırma,
    ana sayfa koşulları.
  - `edu-plans.browser.mjs`: PASS; kart içerikleri, 6 satırlık tablo,
    partner şeridi, iki dil, mobil, eski paketlerin yayınlanmaması.
  - `member-education.browser.mjs`: PASS; 390/768/1024/1440, roller,
    iki dil, kontrast, yeni fiyatlar.
  - `alfa-ui-rollout-p5.browser.mjs`: PASS; standalone sayfalarda açık/koyu
    tema tokenları.
- `alfa-ui-rollout-p5` canlı açık tema turunda stil dosyası yarışı nedeniyle
  bir kez FAIL verdi; ürün hatası değildi. Açık tema döngüsü de
  `waitUntil: 'load'` ile sertleştirildi (`f595eb3`, yalnız test) ve canlı +
  yerel tekrarında PASS aldı. Bu test commit'i deploy edilmedi; yayın kaynağı
  `5acf85d` olarak kalır.
- `git diff --check`: PASS; yalnız Windows LF/CRLF uyarıları.

## Risk

- Değişiklik eğitim içeriği ve CSS ile sınırlı; auth, ödeme ve erişim
  mantığına dokunulmadı.
- Ortak `index.html` sürüm anahtarları değişti; tam nightly ile diğer
  sayfalar da doğrulandı (49/51, kalan iki hata bilinen mobil hatalar).
- Coaching seans günleri manuel planlanır; yeni takvim otomasyonu yoktur.
- Genel release gate **BLOCKED / NO-GO** kalır; iki bilinen mobil hata
  (`alfa-mobile-controls-fixes` 44px, `alfa-drawing-experience` eksik undo)
  bu yayında ele alınmadı.
