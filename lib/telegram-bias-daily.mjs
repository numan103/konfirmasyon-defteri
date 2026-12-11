// Günlük 09:00 / 16:00 TSİ BTC 15M bias paylaşımı.
// Native-free PNG: Node veya Cloudflare üzerinde aynı görsel üretilir.
// CLI tarafında gerçek gönderim yalnızca
// BIAS_DAILY_ENABLED=1 iken yapılır; varsayılan kuru çalışmadır.
import { getCandles } from './telegram-qa.mjs';
import { buildBiasChartModel, biasDailyCaption } from './telegram-bias-chart.mjs';
import { renderWorkerBiasChart } from './telegram-bias-worker-image.mjs';
import { sendTelegramPhoto } from './telegram.mjs';
import { collectCoinalyzeData, coinalyzePressure, trNumber } from './coinalyze.mjs';

const DEFAULT_SYMBOLS = ['BTC'];
const SUPPORTED = new Set(['BTC', 'ETH', 'XAUUSD']);
const CANDLE_SYMBOL = { BTC: 'BTC', ETH: 'ETH', XAUUSD: 'XAUT' };
const TIMEFRAMES = ['4h', '1h', '15m'];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export async function claimBiasDelivery(id) {
  const key = String(process.env.SUPABASE_SERVICE_ROLE || '').trim();
  if (!key) throw new Error('bias_delivery_store_missing');
  const base = process.env.SUPABASE_URL || 'https://fssrtlpjqbavzomynwmg.supabase.co';
  const response = await fetch(base + '/rest/v1/edu_shared', {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { apikey: key, 'Content-Type': 'application/json',
      ...(key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }) },
    body: JSON.stringify({ id, data: { state: 'claimed' }, updated_at: new Date().toISOString() }),
  });
  if (response.status === 409) return false;
  if (!response.ok) throw new Error('bias_delivery_claim_failed');
  return true;
}

export function biasSymbols(value = process.env.BIAS_SYMBOLS) {
  const list = String(value || '')
    .split(/[,\s]+/)
    .map(symbol => symbol.trim().toUpperCase())
    .filter(symbol => SUPPORTED.has(symbol));
  return list.length ? [...new Set(list)].slice(0, 2) : DEFAULT_SYMBOLS.slice();
}

// Istanbul 2016'dan beri sabit UTC+3. Sunucu saat dilimine güvenilmez.
export function biasSlotFor(now = new Date()) {
  const hour = new Date(now.getTime() + 3 * 3600 * 1000).getUTCHours();
  if (hour === 9) return '09:00';
  if (hour === 16) return '16:00';
  return null;
}

export function biasTarget() {
  const chat = String(process.env.BIAS_CHAT_ID || process.env.TG_CHAT_ID || '').trim();
  const raw = process.env.BIAS_THREAD ?? '4';
  const number = Number(String(raw).trim());
  const thread = Number.isSafeInteger(number) && number > 0 ? number : null;
  return {
    chat,
    thread,
    ready: !!String(process.env.TG_BOT_TOKEN || '').trim() && !!chat,
  };
}

export async function runBiasDaily({
  now = new Date(),
  slot = String(process.env.BIAS_SLOT || '').trim(),
  force = String(process.env.BIAS_FORCE || '').trim() === '1',
  enabled = String(process.env.BIAS_DAILY_ENABLED || '').trim() === '1',
  requireM2 = false,
  requirePressure = false,
  evidence,
  symbols = biasSymbols(),
  target = biasTarget(),
  getCandlesFn = getCandles,
  buildModelFn = buildBiasChartModel,
  renderFn = renderWorkerBiasChart,
  sendPhotoFn = sendTelegramPhoto,
  collectPressureFn = collectCoinalyzeData,
  claimDeliveryFn = claimBiasDelivery,
} = {}) {
  const resolvedSlot = slot || biasSlotFor(now);
  const outcome = {
    ok: true,
    enabled,
    dryRun: !enabled,
    slot: resolvedSlot,
    target: { chat: target.chat, thread: target.thread },
    sent: [],
    skipped: [],
    errors: [],
  };
  if (!enabled) { outcome.skipped.push('disabled'); return outcome; }
  if (!resolvedSlot && !force) { outcome.skipped.push('outside_slot'); return outcome; }
  if (!target.ready) { outcome.ok = false; outcome.errors.push({ error: 'target_missing' }); return outcome; }

  for (const symbol of symbols) {
    try {
      const detail = {};
      for (const timeframe of TIMEFRAMES) {
        const row = await getCandlesFn(CANDLE_SYMBOL[symbol] || symbol, timeframe);
        if (!row?.candles?.length) throw new Error('candles_missing');
        detail[timeframe] = row;
      }
      const model = buildModelFn({ detail, symbol, asOf: now.getTime(), timeframe: '15m', view: 'compact', evidence });
      if (requireM2 && model.strategy?.approved !== true) {
        outcome.skipped.push({ symbol, reason: 'm2_not_confirmed' });
        continue;
      }
      let pressure;
      if (requirePressure) {
        const data = symbol === 'BTC' ? await collectPressureFn(now.getTime()) : null;
        pressure = coinalyzePressure(data?.pressureData, now.getTime());
        const structureDirection = model.bias === 'bullish' ? 'long' : model.bias === 'bearish' ? 'short' : null;
        if (!pressure || structureDirection !== pressure.direction ||
            (model.strategy?.plan && model.strategy.plan.levels.direction !== pressure.direction) ||
            (requireM2 && !model.strategy?.plan)) {
          outcome.skipped.push({ symbol, reason: 'pressure_not_confirmed' });
          continue;
        }
      }
      const photo = renderFn(model);
      if (!photo || !photo.length) throw new Error('chart_render_empty');
      const bytes = Buffer.isBuffer(photo) ? photo : Buffer.from(photo);
      if (bytes.length > MAX_PHOTO_BYTES) throw new Error('chart_too_large');
      const plan = model.strategy?.plan;
      const caption = pressure ? [
        `${plan ? 'M2 0.382 · Limit bekliyor' : 'BTCUSDT · Yön baskısı'} · ${pressure.direction === 'long' ? 'Yukarı' : 'Aşağı'}`,
        plan ? `Giriş ${trNumber(plan.levels.entry, 2)} · Stop ${trNumber(plan.levels.stop, 2)} · Hedef ${trNumber(plan.levels.tp, 2)} (2,5R)` : 'İşlem sinyali değil; bu paylaşım yalnızca yön baskısını gösterir.',
        plan ? 'Limit dolmazsa işlem yok. Yapı dolumdan önce geçersizleşirse plan iptal.' : '0.382 planı ayrı teyit gerektirir.',
        `24s · Fiyat %${trNumber(pressure.priceChangePct, 2)} · Spot CVD / hacim %${trNumber(pressure.flowShare * 100, 2)} · USD OI %${trNumber(pressure.oiGrowthPct, 2)}`,
        `Long/Short ${trNumber(pressure.ratio, 2)} · kalabalık göstergesi; yön teyidi değil.`,
        'Kaynak: Coinalyze, kapanmış saatlik agregasyon.',
      ].join('\n') : biasDailyCaption(model, { slot: resolvedSlot || 'manuel' });
      if (pressure) {
        const day = new Date(now.getTime() + 3 * 3600000).toISOString().slice(0, 10);
        const key = plan ? `bias_m2_BTC_${plan.msb.t}_${pressure.direction}` : `bias_pressure_BTC_${day}_${pressure.direction}`;
        if (!await claimDeliveryFn(key)) {
          outcome.skipped.push({ symbol, reason: 'already_claimed' });
          continue;
        }
      }
      const response = await sendPhotoFn(
        bytes,
        caption,
        target.chat,
        target.thread,
        { filename: 'alfa-bias.png' },
      );
      const delivered = response?.result;
      if (response?.ok !== true || (pressure && (!Number.isSafeInteger(delivered?.message_id) ||
          delivered?.chat?.username?.toLowerCase() !== target.chat.slice(1).toLowerCase() ||
          delivered.message_thread_id !== target.thread))) {
        outcome.errors.push({ symbol, error: 'telegram_rejected', http: response?.http ?? null });
        continue;
      }
      outcome.sent.push({ symbol, messageId: response.result?.message_id ?? null });
    } catch (error) {
      const message = String(error?.message || error);
      outcome.errors.push({ symbol, error: /^[a-z_0-9]+$/.test(message) ? message.slice(0, 120) : 'bias_delivery_failed' });
    }
  }
  if (!outcome.sent.length && (outcome.errors.length || !outcome.skipped.length)) outcome.ok = false;
  return outcome;
}
