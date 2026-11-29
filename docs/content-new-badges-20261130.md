# Yeni içerik rozeti — 48 saat

## Kontrat

Kullanıcı isteği: yeni podcast veya yeni içerik sol üstünde iki gün “YENİ”.

- Podcast, son video, dergi kartları ve bölüm içerikleri, eğitim dergi
  okuyucusu, günlük notlar ve işlem akışı gerçek yayın zamanıyla işaretlenir.
- Süre tam 172.800.000 ms; başlangıç dahil, 48 saat sınırı hariçtir.
  Gelecek, eksik ve bozuk tarihler rozet üretmez.
- Sayfa yenileme, içeriğin tekrar çizilmesi veya title edit süreyi uzatmaz.
- Yeni podcast bugün yayınlanıyorsa saat gece yarısı değil gerçek yayın
  anıdır. Aynı sesin başlık/açıklama düzenlemesi eski zamanı korur.
- Tarihi kullanıcı tarafından geçmişe seçilen bölüm, seçilen tarihe göre
  değerlendirilir. Eski videoyu bugün fetch etmek videoyu yeni yapmaz.
- Sol üst, altın renk, yüksek kontrast; pointer-events yok. Yer ayrıldığı
  için oynatma/düzenleme kontrollerinin üstüne binmez.
- Sayfa açıkken de en yakın expiry için tek timer ile gizlenir; tekrar
  odaklanma/visibilitychange ve dinamik içerik değişimleri yeniden kontrol edilir.
- Özellik kayıt defterinin eski 7 günlük penceresi de açık kullanıcı
  gereksinimine göre iki güne indirildi; eski testler bu yeni kontrata
  uyarlandı. Tarihsiz özellikler veya keyfi DOM değişimleri yeni sayılmaz.

## Dosyalar

- `assets/content-freshness.mjs`, `assets/content-badges.mjs`, `assets/content-badges.css`
- `assets/alfa-podcast.mjs`, `assets/member-video.mjs`
- `assets/magazine-reading.mjs`, `assets/mentorship-trades.mjs`
- `assets/site-features.mjs`, `assets/site-new.mjs`, `assets/site-new.css`
- `index.html`: dergi/not yayın zamanları, yeni assets ve cache sürümleri.
- Testler: `tests/content-freshness.test.mjs`,
  `tests/browser/content-badges.browser.mjs`, podcast/member-media browser,
  site-features/whats-new/new-badge/member-media/alfa-longform-reading unit.

## Doğrulama

- Full unit: 1319/1319 PASS.
- Yeni rozet browser: PASS; 320/390/768/1024/1440 px, sol üst geometri,
  kontrol çakışması, 48 saat ±1ms, future/old, re-render, dil değişimi.
- Podcast browser: PASS; yeni bölüm rozeti ve gerçek yayın saati,
  başlık düzenlemesinde publication timestamp'in korunması.
- Member-media, dergi ve mentorship-trades browser: PASS.
- Tam nightly arka planda başlatıldı; sonuç ayrı QA raporunda tutulur,
  henüz tamamlanmadıysa PASS olarak yazılmaz.

## Risk

Shared web/mobile DOM ve özellik kayıt defteri etkilenir. Yeni API,
auth değişimi, DB migration veya kullanıcı verisi yazısı yoktur.
İçerik rozeti publication metadata'sını esas alır; başka yeni içerik
rendereri eklenirse `data-content-published-at` alanı verilmelidir.
Finansal hesap/replay/paper/execution değişmedi.
Release gate `BLOCKED / NO-GO` değiştirilmedi.
