# Site sadeleştirme production yayını — 1 Aralık 2026

- Yetki: kullanıcı “tamam yayınla bakalım göreyim” diyerek production yayınını istedi.
- Hedef: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- Yayınlanan commit: `84fa6344347d0362105dcbeff87d5a1bc5d60e25`.
- Deployment: `a62d6324-5b6c-4710-8cea-cc8c58787f10`.
- Sabit URL: https://a62d6324.alfa-traders.pages.dev.
- Önceki production / rollback: `8118b058-2e05-48b9-89cc-7b4fe9892994`,
  kaynak `8d6f8a147ee6d20a7c3a5fa750fdc38dd8417df4`.
- Rollback URL: https://8118b058.alfa-traders.pages.dev.

## Kapsam

Ana menü sadeleştirildi. Gelir/Gider, haftalık değerlendirme, çalışma panosu,
zaman ve strateji **Ek** dizininde. Mevcut veriler/çocuk modül izinleri korunur.
Alfa Influencer son menü öğesidir. Charts içinde masaüstünde **Araçlar**,
telefonda grafik **Menü** üzerinden **Checklist / Hesaplayıcı** açılır.
Hesaplayıcı açık pariteyi kullanır; eski fiyatlar parite değişiminde temizlenir.
Checklist mevcut kişisel kriterleri ve oturum/üyelik kapısını kullanır.

## İzolasyon

Commit `git archive` ile temiz bir yayın klasörüne çıkarıldı.
Yerel `.env`, `.session-claim`, `artifacts/`, `.qa-reports/` pakete alınmadı.
Git push/merge, staging deploy, DB migration, production hesap/veri değişikliği
ve Telegram gönderimi yapılmadı. Mevcut mobil kod korundu; chart core'a yalnız
araç başlangıcı ve salt-okunur sembol/fiyat callback'i eklendi.

## Verification

- Yayın öncesi full unit: **1352/1352 PASS**.
- Yayın öncesi yeni browser regresyonu: **PASS**, 390/768/1024/1440 px,
  landscape, navigasyon, seçili parite, hesap ve checklist erişim kapısı.
- Son geniş tarama: **49/51 PASS, fail=2, retried=0**;
  `.qa-reports/all-20261201-154938`. Bilinen mobil 44px hedef ölçüsü ve
  `missing edit action: undo` hataları sürüyor.
- Wrangler Worker/Functions derlemesi ve deploy başarılı.
- Pages listesi **Production / main / 84fa634** kaydını doğruladı.
- Canlı HTTP 200 ve SHA-256 eşleşmesi: `index.html`, `alfa-charts.html`,
  `alfa-charts.mjs?v=134`, üç yeni trade-tools varlığı, iki checklist-embed
  varlığı, `site-guide.mjs?v=8`; ayrıca korunmuş mobil CSS, watchlist ve SW.
- `node tests/browser/site-simplification.browser.mjs --url=https://alfa-trader.com`:
  **PASS**. Gerçek yayın dosyaları yüklenir; tüm API/piyasa çağrıları sentetik
  fixture ile karşılanır. Gerçek hesap/kullanıcı verisi kullanılmaz.

Production-smoke wrapper çalıştırılmadı. Bu doğrulama canlı özel veri akışının
veya finansal hesapların bağımsız doğrulaması değildir. Hesaplayıcı emir
göndermez; miktar baz birim, bakiye/risk kotasyon para birimindedir.

Genel release-readiness durumu **BLOCKED / NO-GO** olarak korunur.
