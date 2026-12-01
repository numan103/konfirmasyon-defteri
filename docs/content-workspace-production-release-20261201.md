# İçerik Stüdyosu / Eğitim / owner-only Ek production yayını

- Yetki: kullanıcı “tamam yayına al” dedi.
- Hedef: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- Yayınlanan commit: `3dc2f49ce1689d0a136ee016d54034731c14ac30`.
- Deployment: `df7eeaf3-07aa-48d5-b639-db778dd93e92`.
- Sabit URL: https://df7eeaf3.alfa-traders.pages.dev.
- Rollback: `c5a4b51b-5ff7-400e-b8c7-1a8b9bd0071d`,
  kaynak `b11f82e1263c9bf2e378256a3e97ffea250ecafc`.
- Rollback URL: https://c5a4b51b.alfa-traders.pages.dev.

## Kapsam / dosyalar

`index.html`, `assets/content-workspace.css`: modern iki çalışma alanlı
İçerik Stüdyosu, günlük not arama/yayın filtreleri, yalnız sahibine Ek menü/rota.
`assets/my-portfolio.mjs`: Portföyüm emekliye ayrıldı; arşivleri silmeden,
okumadan/dönüştürmeden girişleri kapatıldı. Paylaşılan portföy korundu.

`assets/edu-plans.mjs`, `edu-application.mjs`, `edu-checkout.mjs`,
`education-crm.mjs`, `education-crm-model.mjs`, `lib/edu-access.mjs`,
`lib/education-crm.mjs`, `assets/partners/propr-trader-ahmet.jpg`:
ücretsiz temel dersler, ücretli seçenekler, ayrı Propr başvuru/CRM yolu.
Propr: https://app.propr.xyz/r/TRADERAHMET, kod `traderahmet`.
Mevcut tutarlar, cüzdan, ders adetleri ve eski Breakout hakları korundu.

`api/analytics.mjs`, `index.html`: ana sayfa kapağı gerçek okuma sayılmaz;
bilinen sahip/test kimlikleri ziyaret, ilgi ve erişim dönüşüm özetlerinden
çıkarılır. Ham veriler silinmez. Anonim çıkış yapmış ziyaretin kişiye
eşlenememesi ve bilinmeyen diğer premium adresler QA raporunda belirtilmiştir.

İlgili regresyon testleri aynı commit'e dahil. Tam dosya/davranış ve
regresyon kaydı: `docs/content-workspace-education-qa-20261201.md`.
Charts Checklist/Hesaplayıcı veya mobil Charts ürün dosyaları değiştirilmedi.

## İzolasyon

Temiz `git archive` export'undan deploy edildi:
`C:\Users\Pc\AppData\Local\Temp\opencode\content-workspace-3dc2f49`.
`.env`, `.session-claim`, `artifacts/`, `.qa-reports/` export'ta yok.
Git push/merge, staging yayını, DB migration, gerçek hesap/ödeme yazımı,
Telegram gönderimi veya bias workflow aktivasyonu yapılmadı.

## Verification

- Yayın öncesi full unit: **1360/1360 PASS**;
  `.qa-reports/content-workspace-release-unit.log`.
- `content-workspace.browser.mjs`: yerelde ve **https://alfa-trader.com** PASS.
  390/768/1440, iki stüdyo modu, arama/durum filtreleri, overflow, emekli
  kişisel portföy, Propr linki ve sentetik başvuru gönderimi, page errors=[].
- `member-education.browser.mjs`: yerelde ve **https://alfa-trader.com** PASS.
  Owner/admin/guest/free/ref, 390/768/1024/1440, iki dil/tema, kontrast,
  ücretsiz bölüm/Propr, tutarların korunması.
- `daily-theme-portfolio-tabs.browser.mjs`: yerel PASS; kayıt korunması,
  hesap izolasyonu, fiyat isteği yapılmaması, tema kapsamı.
- Canlı API/piyasa trafiği browser regresyonlarında fixture ile karşılandı;
  gerçek kullanıcı, özel production veri veya ödeme kullanılmadı.
- Wrangler Worker/Functions derlemesi ve deploy başarılı. Deployment listesi
  **Production / main / 3dc2f49** kaydını doğruladı.
- Canlı HTTP 200 + SHA-256: **12/12 MATCH** (HTML, yeni stil, Eğitim/CRM/checkout/
  portföy modülleri, Propr görseli ve korunmuş Charts HTML/core/mobil CSS).
- `git diff --check`: PASS; yalnız Windows LF/CRLF uyarıları.

Genel nightly'nin ilk turu 44/51 idi; eski Ek fixture'ları güncellendi.
İkinci tam tur yayın sırasında henüz tamamlanmamıştı; sonradan **48/51 PASS,
fail=3, retried=0** olarak tamamlandı (`.qa-reports/all-20261201-201436`).
Workspace, site-feature-gating ve charts-feature-nav PASS. Ek hata `alfa-ui-f0`
fixture'ının emekli Portföyüm bağlantısını tıklanabilir beklemesiydi.
Test, bağlantının CSS ile gizli olduğunu ayrıca doğrulayacak şekilde
güncellendi; bağımsız F0 turu tüm kontrollerde PASS. Bu takipte ürün kodu
değişmedi ve yeniden deploy yapılmadı. Son tam nightly hâlâ 48/51 olarak raporlanır.
Genel QA yeşil ilan edilmedi. Önceden bilinen iki mobil hata
(44px hedef ve eksik undo) ve genel **BLOCKED / NO-GO** gate korunur.
Bu yayın yalnız kullanıcının açık release isteğiyle yapılmıştır.
Production-smoke wrapper çalıştırılmadı.
