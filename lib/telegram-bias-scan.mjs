import { closedBars, pivotCandidates, msbCheck, m2Levels, TF_MS } from './alpha-strategy-v16.mjs';
import { coinalyzePressure, trNumber } from './coinalyze.mjs';

// Use the same contract as the published charts. Never mix spot and perpetual
// anchors, or fill a missing candle from another venue.
export async function biasCandles(now, fallback, request = fetch, replay = false) {
  const frames = ['15m', '1h', '4h'];
  const load = async primary => Object.fromEntries(await Promise.all(frames.map(async tf => {
    const interval = TF_MS[tf] / 60000;
    let row;
    if (primary) {
      const response = await request(`https://api.bybit.com/v5/market/kline?category=linear&symbol=BTCUSDT&interval=${interval}&limit=200` + (replay ? `&end=${now-1}` : ''),
        { signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw new Error('bybit_unavailable');
      const data = await response.json();
      if (data.retCode !== 0) throw new Error('bybit_unavailable');
      row = { source: 'Bybit Perpetual', at:Number(data.time), candles: data.result.list.map(([t,o,h,l,c,v]) =>
        ({ t:+t, o:+o, h:+h, l:+l, c:+c, v:+v })) };
    } else row = await fallback('BTC', tf);
    const candles = closedBars(row?.candles, tf, now);
    const last = Math.floor(now / TF_MS[tf]) * TF_MS[tf];
    if (!row?.source || candles.length < 64 || candles.at(-1).closeTime !== last ||
        candles.slice(-64).some((b,i) => b.closeTime !== last - (63-i)*TF_MS[tf]))
      throw new Error('candles_missing_' + tf);
    const current = !replay && primary && tf === '15m' && row.candles.find(b => b.t === last);
    const quote = current?.c > 0 && Number.isFinite(current.c) && row.at >= last && Math.abs(row.at-now) < 60000
      ? { price:current.c, at:row.at, source:row.source } : null;
    return [tf, { source: row.source, candles, quote }];
  })));
  try { return await load(true); } catch (error) {
    if (replay) throw error;
    const detail = await load(false);
    if (new Set(frames.map(tf => detail[tf].source)).size !== 1) throw new Error('mixed_candle_sources');
    return detail;
  }
}

// Local 2/2 pivots describe a watch candidate only. They never set reviewed,
// authorize a limit or replace the external swing/HTF review in evaluateM2.
export function scanReversal(candles, asOf) {
  const bars = closedBars(candles, '15m', asOf).slice(-64);
  if (bars.length < 7 || bars.some((b,i) => i && b.t !== bars[i-1].closeTime)) return null;
  const pivots = pivotCandidates(bars);
  const latest = pivots.filter(p => p.knownAt === bars.at(-1).closeTime);
  if (latest.length !== 1) return null;
  const end = latest[0], long = end.kind === 'high', direction = long ? 'long' : 'short';
  const trigger = pivots.filter(p => p.kind !== end.kind && p.t < end.t).at(-1);
  if (!trigger) return null;
  if (pivots.some(p => p.kind === end.kind && p.t > trigger.t && p.t < end.t)) return null;
  const prior = pivots.filter(p => p.kind === trigger.kind && p.t < trigger.t).at(-1);
  const swing = pivots.filter(p => p.kind === end.kind && p.t < trigger.t).at(-1);
  if (!prior || !swing || (long ? trigger.price >= prior.price : trigger.price <= prior.price)) return null;
  const broken = b => long ? b.c > swing.price : b.c < swing.price;
  const bar = bars.find(b => b.t > swing.t && broken(b));
  if (!bar || bar.t <= trigger.t || bar.t > end.t || bar.t < Math.max(trigger.knownAt, swing.knownAt)) return null;
  const msb = msbCheck(bar, swing, direction);
  if (!msb.valid || (long ? bar.c <= bar.o : bar.c >= bar.o)) return null;
  // The internal pivot identifies the break, not the origin of the impulse.
  // Stop looking back at the previous visit to the terminal price. Never
  // borrow an older leg's extreme or guess a pivot at the window boundary.
  const boundary = bars.slice(0,end.i).findLastIndex(b => long ? b.h >= end.price : b.l <= end.price);
  if (boundary >= trigger.i) return null;
  const leg = bars.slice(boundary+1,end.i);
  const extreme = long ? Math.min(...leg.map(b=>b.l)) : Math.max(...leg.map(b=>b.h));
  const start = pivots.find(p => p.kind === trigger.kind && p.i > boundary &&
    p.i <= trigger.i && p.price === extreme);
  if (!start || (long ? bars[end.i].l < extreme : bars[end.i].h > extreme)) return null;
  const levels = m2Levels(direction, start.price, end.price);
  const pullback = bars.slice(end.i + 1);
  if (pullback.some(b => long ? b.l <= levels.stop : b.h >= levels.stop)) return null;
  const touched = pullback.some(b => long ? b.l <= levels.entry : b.h >= levels.entry);
  const retestWatch = touched && (long ? bars.at(-1).c > levels.entry : bars.at(-1).c < levels.entry);
  return { candidateOnly: true, levels, msb, evidence: { swing, start, end }, touched, retestWatch, knownAt: end.knownAt };
}

export function scanCaption(model, data, now) {
  const candidate = model.strategy?.candidate, plan = model.strategy?.plan;
  const setup = plan || candidate;
  const pressure = coinalyzePressure(data, now);
  const age = now / 1000 - data?.at;
  const fresh = age >= 0 && age < 7200;
  const pct = v => fresh && Number.isFinite(v) ? '%' + trNumber(v, 2) : 'veri yok';
  const lines = [`BTCUSDT · 1H ${model.htf.h1 || 'belirsiz'} / 4H ${model.htf.h4 || 'belirsiz'}`];
  if (setup) {
    const { direction, entry, stop, tp } = setup.levels;
    lines.push(`15 dk M2 0.382 · ${direction === 'long' ? 'Long' : 'Short'} · ${plan ? 'Limit bekliyor' : 'Aday, işlem teyidi yok'}`,
      `MSB ${trNumber(setup.msb.level, 2)} · Gövde %${trNumber(setup.msb.bodyRatio * 100, 1)}`,
      `0.382 ${trNumber(entry, 2)} · 0.805 stop ${trNumber(stop, 2)} · 2,5R hedef ${trNumber(tp, 2)}`,
      plan ? 'Limit dolmazsa işlem yok.' : candidate.retestWatch ? 'İlk temas geçti. Fiyat 0.382’yi geri aldı; yeniden test izleniyor. Yeni giriş değil.' :
        candidate.touched ? 'Aday belirlenmeden önce seviye görüldü. Yeni giriş değil.' : 'Ana swing ve HTF ilişkisi inceleme bekliyor.');
    if ((model.bias === 'bearish' && direction === 'long') || (model.bias === 'bullish' && direction === 'short'))
      lines.push('15 dk hareketi üst zaman yönüne ters.');
  } else {
    lines.push('Yeni 0.382 kurulumu yok. Çizgiler koşullu senaryolar.');
    if (Number.isFinite(model.upper) && Number.isFinite(model.lower))
      lines.push(`${trNumber(model.upper,2)} üzerinde tutunma alıcıları, ${trNumber(model.lower,2)} altında kalıcılık satıcıları destekler.`);
  }
  lines.push(`Coinalyze 24s · Fiyat ${pct(data?.priceChangePct)} · Spot CVD/hacim ${pct(data?.flowShare * 100)} · USD OI ${pct(data?.oiGrowthPct)}`,
    `Long/Short ${fresh && Number.isFinite(data?.lsr?.ratio) ? trNumber(data.lsr.ratio,2) : 'veri yok'} · ${pressure ? (pressure.direction === 'long' ? 'Alış' : 'Satış') + ' baskısı' : 'Akış teyidi yok'}`);
  if (fresh && data.priceChangePct * data.flowShare < 0)
    lines.push('Fiyat ve spot CVD ters yönde; spot akış hareketi desteklemiyor.');
  if (fresh && data.oiGrowthPct < 0) lines.push('USD açık pozisyon azalıyor; yeni pozisyon artışı teyit edilmedi.');
  return lines.join('\n');
}
