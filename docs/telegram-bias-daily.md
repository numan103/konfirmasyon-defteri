# Günlük bias fotoğrafları (10:00 / 16:00 TSİ)

Amaç: her gün iki kez, public charts hedefinde fotoğraflı bias paylaşımı.
Varsayılan olarak **kapalıdır**; etkinleştirilmeden hiçbir mesaj göndermez.

## Zamanlama

`.github/workflows/bias-daily.yml` iki UTC cron çalıştırır:

- `0 7 * * *` = 10:00 TSİ
- `0 13 * * *` = 16:00 TSİ

İstanbul 2016'dan beri sabit UTC+3'tür. GitHub gecikmesi olsa bile workflow
tetiklenen cron'dan slotu hesaplar; sunucu saat dilimine güvenilmez.

## Gönderim

`scripts/bias-daily.mjs` -> `lib/telegram-bias-daily.mjs`.

- Varsayılan semboller `BTC,ETH`; `BIAS_SYMBOLS` ile en fazla iki destekli
  sembol (`BTC`, `ETH`, `XAUUSD`) seçilir.
- Grafik `buildBiasChartModel` + yerel Resvg ile üretilir; Cloudflare Worker
  paketine girmez. GitHub Actions Node 22 kullanır.
- Fotoğraf 2 MB'ı aşarsa gönderilmez (`chart_too_large`).
- Caption yalnızca gözlenen referansları ve iki koşullu senaryoyu yazar; hedef,
  teyit veya kazanç iddiası üretmez.
- Bir sembol hata verirse diğeri yine denenir; sonuç JSON olarak raporlanır.

## Etkinleştirme (release ayrı adım)

Repository ayarlarında:

| Ad | Tür | Değer |
| --- | --- | --- |
| `BIAS_DAILY_ENABLED` | variable | `1` |
| `BIAS_SYMBOLS` | variable (opsiyonel) | `BTC,ETH` |
| `BIAS_THREAD` | variable (opsiyonel) | public charts thread no |
| `BIAS_CHAT_ID` | secret (opsiyonel) | hedef chat; yoksa `TG_CHAT_ID` |
| `TG_BOT_TOKEN` | secret | bot token |

`BIAS_CHAT_ID` yoksa `TG_CHAT_ID`, `BIAS_THREAD` yoksa `TG_THREAD` kullanılır.
Thread varsayılanı `4`'tür; yanlış hedefe göndermemek için release öncesi
`BIAS_CHAT_ID` + `BIAS_THREAD` açıkça verilmelidir.

## Kuru çalıştırma

```powershell
node scripts/bias-daily.mjs
```

`BIAS_DAILY_ENABLED=1` yoksa `{ dryRun: true, skipped: ["disabled"] }` döner.
`BIAS_FORCE=1` yalnızca saat penceresi dışında elle denemek içindir; üretimde
kullanılmaz.

## Kapsam dışı

- Gerçek kullanıcı hesabı, emir, ödeme veya production veri yazımı yoktur.
- Public kanal dışındaki sohbetlere gönderim yapılmaz.
- Bu doküman release izni değildir; `docs/alfa-charts-release-readiness.md`
  `BLOCKED / NO-GO` kalır.
