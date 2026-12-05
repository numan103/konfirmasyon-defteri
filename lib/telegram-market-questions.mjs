// Source-backed answers for concrete data questions; no model-generated numbers.
const normalize = text => String(text || '').toLowerCase().replace(/ı/g, 'i')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const finite = value => typeof value === 'number' && Number.isFinite(value);
const number = (value, digits = 0) => value.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const date = ms => new Date(ms).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul',
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' TSİ';

export function requestedMetrics(question) {
  const q = normalize(question);
  if (/ne demek|nasil hesap|tanimi|ogret/.test(q)) return [];
  const patterns = [
    ['oi', /\boi\b|open\s*interest|acik\s+pozisyon/],
    ['cvd', /\bcvd\b|kumulatif\s+(?:hacim|delta)/],
    ['lsr', /\blsr\b|long\s*[/ -]\s*short|long short/],
    ['funding', /funding|fonlama/],
    ['liquidations', /likidasyon|liquidation/],
    ['orderbook', /order\s*book|emir\s+defter|alis.*satis.*duvar/],
  ];
  return patterns.filter(([, re]) => re.test(q)).map(([key]) => key);
}

export function marketSourceFailure(error) {
  const text = String(error || '');
  if (/key_missing/i.test(text)) return 'Coinalyze API anahtarı sunucuda yapılandırılmamış.';
  if (/429|rate.?limit/i.test(text)) return 'Veri sağlayıcısının istek sınırına ulaşıldı; şu anda güncel veri alınamadı.';
  if (/401|403/.test(text)) return 'Veri sağlayıcısı erişimi onaylamadı; API yetkisi kontrol edilmeli.';
  if (/timeout|abort/i.test(text)) return 'Veri sağlayıcısına erişim zaman aşımına uğradı.';
  return 'Veri sağlayıcısından güncel veri alınamadı.';
}

export function formatRequestedMarketData(question, data = {}, now = Date.now()) {
  const keys = requestedMetrics(question), q = normalize(question);
  // The current collector is BTC-only. Never relabel BTC flow as ETH/gold.
  if (/\b(?:eth(?:usdt)?|ethereum|altin|gold|xau(?:usd|t)?|sol(?:usdt)?|bnb|xrp|doge|ada|avax)\b/.test(q)) {
    return 'Mevcut OI/CVD ve emir defteri hattı BTC kapsamındadır. ETH/altın/diğer varlık için bağlı canlı kaynak yok; BTC verisini o varlığa aitmiş gibi sunmam.';
  }
  const c = data.coinalyze;
  const at = finite(c?.at) ? c.at * 1000 : NaN;
  const fresh = Number.isFinite(at) && at <= now && now - at <= 90 * 60000;
  const lines = ['BTC · İstenen piyasa verileri'];
  const missing = label => label + ': ' + (data.coinalyzeError ? marketSourceFailure(data.coinalyzeError) :
    c && !fresh ? 'Kaynak zaman damgası eski veya geçersiz; anlık veri olarak kullanmıyorum.' : 'Geçerli veri yok; sıfır kabul etmiyorum.');
  for (const key of keys) {
    if (key === 'oi') {
      if (!fresh || !finite(c.oi?.total) || !(c.oi?.count > 0)) { lines.push(missing('Open Interest (OI)')); continue; }
      let text = 'Open Interest (OI): ' + number(c.oi.total / 1e9, 2) + ' milyar USD · ' + c.oi.count + ' kontrat.';
      if (finite(c.oiPrev?.total) && c.oiPrev.total > 0 && c.oiPrev.count > 0) {
        const change = (c.oi.total / c.oiPrev.total - 1) * 100;
        text += ' 24 saat değişim: ' + (change >= 0 ? '+' : '') + number(change, 1) + '%.';
      }
      lines.push(text, 'OI açık pozisyon büyüklüğüdür; tek başına long/short yönü göstermez.');
    } else if (key === 'cvd') {
      if (!fresh || !finite(c.cvd?.coin) || !(c.cvd?.bars > 0)) { lines.push(missing('Spot CVD')); continue; }
      lines.push('Spot CVD (son 24 saat): ' + (c.cvd.coin > 0 ? '+' : '') + number(c.cvd.coin) + ' BTC' +
        (finite(c.cvd.usd) ? ' · yaklaşık ' + number(c.cvd.usd / 1e6, 1) + ' milyon USD' : '') + '.',
        c.cvd.coin > 0 ? 'Agregasyonda agresif alış hacmi baskın; bu tek başına yükseliş teyidi değildir.' :
          c.cvd.coin < 0 ? 'Agregasyonda agresif satış hacmi baskın; bu tek başına düşüş teyidi değildir.' : 'Net agresif hacim farkı sıfır.');
    } else if (key === 'lsr') {
      if (!fresh || !finite(c.lsr?.ratio) || !(c.lsr?.markets > 0)) { lines.push(missing('Long/Short')); continue; }
      lines.push('Long/Short hesap oranı: ' + number(c.lsr.ratio, 2) +
        (finite(c.lsr.longPct) && finite(c.lsr.shortPct) ? ' · long %' + number(c.lsr.longPct, 1) + ' / short %' + number(c.lsr.shortPct, 1) : '') +
        '. Pozisyon notional oranı değildir.');
    } else if (key === 'orderbook') {
      const fetched = Date.parse(data.fetchedAt || '');
      if (!data.orderbook?.bidWalls?.length || !Number.isFinite(fetched) || now - fetched > 10 * 60000 || fetched > now) {
        lines.push('Emir defteri: güncel veri alınamadı.'); continue;
      }
      for (const [label, walls] of [['Alış', data.orderbook.bidWalls], ['Satış', data.orderbook.askWalls || []]]) {
        const valid = walls.filter(row => finite(Number(row[0])) && Number(row[0]) > 0 && finite(Number(row[1])) && Number(row[1]) > 0);
        const top = valid.reduce((a, b) => !a || Number(b[1]) > Number(a[1]) ? b : a, null);
        if (top) lines.push(label + ' duvarı: ' + number(Number(top[0]), 2) + ' USD · ' + number(Number(top[1]), 2) + ' BTC.');
      }
      lines.push('Kaynak: BTC emir defteri · alınma zamanı ' + date(fetched) + '. Duvarlar değişebilir.');
    } else {
      lines.push((key === 'funding' ? 'Funding / fonlama' : 'Likidasyon') +
        ': bu botta bağlı canlı kaynak henüz yok; öğretilen tarihsel notlardan güncel sayı üretmem.');
    }
  }
  if (keys.some(key => ['oi', 'cvd', 'lsr'].includes(key))) {
    lines.push('Kaynak: Coinalyze · BTC agregasyonu · saatlik seri, son 24 saat.' +
      (Number.isFinite(at) ? ' Veri kesimi: ' + date(at) + '.' : ' Kaynak zaman damgası alınamadı.'));
  }
  lines.push('Veri görünümü; yatırım tavsiyesi değildir.');
  return lines.join('\n\n');
}
