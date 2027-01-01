// Hafta içi 15 dk BTC 15M taraması; yalnızca hazır kurulum/akış koşulu olunca paylaşım.
// Native-free PNG: Node veya Cloudflare üzerinde aynı görsel üretilir.
// CLI tarafında gerçek gönderim yalnızca
// BIAS_DAILY_ENABLED=1 iken yapılır; varsayılan kuru çalışmadır.
import { getCandles } from './telegram-qa.mjs';
import { buildBiasChartModel, biasDailyCaption } from './telegram-bias-chart.mjs';
import { renderWorkerBiasChart } from './telegram-bias-worker-image.mjs';
import { sendTelegramPhoto } from './telegram.mjs';
import { collectCoinalyzeData, coinalyzePressure, trNumber } from './coinalyze.mjs';
import { biasCandles, scanCaption, scanReversal } from './telegram-bias-scan.mjs';
import { recordBtcSignal, validBtcLevels } from './telegram-bias-outcome.mjs';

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

// Istanbul'da Cumartesi/Pazar (UTC+3). Otomatik bias hafta sonu gönderilmez.
export function biasWeekend(now = new Date()) {
  const day = new Date(now.getTime() + 3 * 3600 * 1000).getUTCDay();
  return day === 0 || day === 6;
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
  scan = false,
  replay = false,
  loadScanFn = biasCandles,
  evidence,
  symbols = biasSymbols(),
  target = biasTarget(),
  getCandlesFn = getCandles,
  buildModelFn = buildBiasChartModel,
  renderFn = renderWorkerBiasChart,
  sendPhotoFn = sendTelegramPhoto,
  collectPressureFn = collectCoinalyzeData,
  claimDeliveryFn = claimBiasDelivery,
  recordSignalFn = recordBtcSignal,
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
  if (!replay && biasWeekend(now)) { outcome.skipped.push('weekend'); return outcome; }
  if (!resolvedSlot && !force) { outcome.skipped.push('outside_slot'); return outcome; }
  if (!target.ready) { outcome.ok = false; outcome.errors.push({ error: 'target_missing' }); return outcome; }

  for (const symbol of symbols) {
    try {
      const detail = scan ? await loadScanFn(now.getTime(), getCandlesFn) : {};
      if (!scan) for (const timeframe of TIMEFRAMES) {
        const row = await getCandlesFn(CANDLE_SYMBOL[symbol] || symbol, timeframe);
        if (!row?.candles?.length) throw new Error('candles_missing');
        detail[timeframe] = row;
      }
      const quote = scan ? detail['15m'].quote : null;
      const model = buildModelFn({ detail, symbol, asOf: Math.max(now.getTime(), quote?.at || 0), quote, timeframe: '15m', view: 'compact', evidence });
      let scanKey, scanText;
      if (scan) {
        const at = now.getTime();
        const candidate = scanReversal(detail['15m'].candles, at);
        const direction = model.bias === 'bullish' ? 'long' : model.bias === 'bearish' ? 'short' : null;
        const changed = !replay && direction && model.lastClosedAt % 3600000 === 0 &&
          buildModelFn({ detail, symbol, asOf: at - 900000, timeframe: '15m', view: 'compact' }).bias !== model.bias;
        if (!candidate && !changed && !model.strategy?.approved) {
          outcome.skipped.push({ symbol, reason: 'no_new_setup' });
          continue;
        }
        let data;
        try { if (!replay) data = (await collectPressureFn(at))?.pressureData; }
        catch { outcome.flowUnavailable = true; }
        const flow = coinalyzePressure(data, at);
        const reviewed = model.strategy?.approved && flow && direction === flow.direction &&
          model.strategy.plan?.levels.direction === direction ? model.strategy.plan : null;
        model.strategy = { ...model.strategy, approved: !!reviewed, plan: reviewed,
          candidate: reviewed || evidence ? null : candidate };
        const day = new Date(at + 10800000).toISOString().slice(0, 10);
        if (reviewed) scanKey = `bias_m2_BTC_${reviewed.msb.t}_${direction}`;
        else if (model.strategy.candidate) scanKey = `bias_watch_BTC_${candidate.msb.t}_${candidate.levels.direction}`;
        else if (changed && flow?.direction === direction) scanKey = `bias_pressure_BTC_${day}_${direction}`;
        else {
          outcome.skipped.push({ symbol, reason: 'pressure_not_confirmed' });
          continue;
        }
        if (replay) {
          const stamp = now.toLocaleString('tr-TR', { timeZone:'Europe/Istanbul', dateStyle:'short', timeStyle:'short' });
          const { entry, stop, tp, direction:side } = candidate.levels;
          scanText = [
            `BTCUSDT · 15 dk · 0.382 ${side === 'long' ? 'Long' : 'Short'} örneği`,
            `${stamp} TSİ · Bybit Perpetual`,
            'Geçmiş grafik örneği, güncel işlem sinyali değil.',
            `Yerel MSB ${trNumber(candidate.msb.level, 2)} · Gövde %${trNumber(candidate.msb.bodyRatio*100, 1)}`,
            `Giriş ${trNumber(entry, 2)} · Stop ${trNumber(stop, 2)} · 2,5R hedef ${trNumber(tp, 2)}`,
            'Beyaz çizgi olası senaryoyu gösterir, gerçekleşen fiyat hareketini değil.',
          ].join('\n');
        } else scanText = scanCaption(model, data, at);
      }
      if (!scan && requireM2 && model.strategy?.approved !== true) {
        outcome.skipped.push({ symbol, reason: 'm2_not_confirmed' });
        continue;
      }
      let pressure;
      if (!scan && requirePressure) {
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
      const caption = scanText ?? (pressure ? [
        `${plan ? 'M2 0.382 · Limit bekliyor' : 'BTCUSDT · Yön baskısı'} · ${pressure.direction === 'long' ? 'Yukarı' : 'Aşağı'}`,
        plan ? `Giriş ${trNumber(plan.levels.entry, 2)} · Stop ${trNumber(plan.levels.stop, 2)} · Hedef ${trNumber(plan.levels.tp, 2)} (2,5R)` : 'İşlem sinyali değil; bu paylaşım yalnızca yön baskısını gösterir.',
        plan ? 'Limit dolmazsa işlem yok. Yapı dolumdan önce geçersizleşirse plan iptal.' : '0.382 planı ayrı teyit gerektirir.',
        `24s · Fiyat %${trNumber(pressure.priceChangePct, 2)} · Spot CVD / hacim %${trNumber(pressure.flowShare * 100, 2)} · USD OI %${trNumber(pressure.oiGrowthPct, 2)}`,
        `Long/Short ${trNumber(pressure.ratio, 2)} · kalabalık göstergesi; yön teyidi değil.`,
        'Kaynak: Coinalyze, kapanmış saatlik agregasyon.',
      ].join('\n') : biasDailyCaption(model, { slot: resolvedSlot || 'manuel' }));
      if (pressure || scan) {
        const day = new Date(now.getTime() + 3 * 3600000).toISOString().slice(0, 10);
        const key = scanKey ?? (plan ? `bias_m2_BTC_${plan.msb.t}_${pressure.direction}` : `bias_pressure_BTC_${day}_${pressure.direction}`);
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
      if (response?.ok !== true || ((pressure || scan) && (!Number.isSafeInteger(delivered?.message_id) ||
          delivered?.chat?.username?.toLowerCase() !== target.chat.slice(1).toLowerCase() ||
          delivered.message_thread_id !== target.thread))) {
        outcome.errors.push({ symbol, error: 'telegram_rejected', http: response?.http ?? null });
        continue;
      }
      outcome.sent.push({ symbol, messageId: response.result?.message_id ?? null });
      // Persist exact 0.382 levels for outcome tracking only for live BTC posts with levels
      // published to the public Charts topic (never replays, never direction-only pressure posts).
      const setupLevels = (model.strategy?.plan || model.strategy?.candidate)?.levels;
      if (scan && !replay && symbol === 'BTC' && target.chat === '@alfatraderspublic' &&
          target.thread === 4 && Number.isSafeInteger(response.result?.message_id) &&
          setupLevels && validBtcLevels(setupLevels)) {
        try {
          const publishedMs = Number.isFinite(response.result.date) ? response.result.date * 1000 : now.getTime();
          const saved = await recordSignalFn({
            messageId: response.result.message_id, dir: setupLevels.direction,
            entry: setupLevels.entry, stop: setupLevels.stop, tp: setupLevels.tp,
            signalAt: publishedMs, publishedAt: publishedMs,
            kind: model.strategy?.plan ? 'plan' : 'candidate',
          });
          (outcome.signalTracking ||= []).push({ messageId: response.result.message_id, ok: !!saved?.ok });
        } catch {
          (outcome.signalTracking ||= []).push({ messageId: response.result.message_id, ok: false });
        }
      }
    } catch (error) {
      const message = String(error?.message || error);
      outcome.errors.push({ symbol, error: /^[a-z_0-9]+$/.test(message) ? message.slice(0, 120) : 'bias_delivery_failed' });
    }
  }
  if (!outcome.sent.length && (outcome.errors.length || !outcome.skipped.length)) outcome.ok = false;
  return outcome;
}
