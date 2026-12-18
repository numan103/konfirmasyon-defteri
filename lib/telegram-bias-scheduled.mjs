import { timingSafeEqual } from 'node:crypto';
import { runBiasDaily, biasSlotFor } from './telegram-bias-daily.mjs';
import { biasRendererReady } from './telegram-bias-wasm.mjs';
import { requestUser } from './auth.mjs';
import { biasCandles } from './telegram-bias-scan.mjs';

export function makeBiasScheduledHandler({ run = runBiasDaily, now = () => new Date(),
  authenticate = requestUser,
  request = (...args) => fetch(...args) } = {}) {
  return async function scheduledBias(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    const ready = !!process.env.TG_BOT_TOKEN && !!process.env.SUPABASE_SERVICE_ROLE;
    const target = { chat: '@alfatraderspublic', thread: 4, ready };
    if (req.method === 'POST' && req.query?.replay === '1') {
      const user = await authenticate(req);
      if (!user?.admin) return res.status(403).json({ ok:false, error:'admin_required' });
      const at = req.body?.closeTime, age = now().getTime() - at;
      if (!Number.isSafeInteger(at) || at % 900000 || age < 900000 || age > 86400000)
        return res.status(400).json({ ok:false, error:'invalid_replay_close' });
      if (!ready) return res.status(503).json({ ok:false, error:'bias_delivery_not_configured' });
      const result = await run({ now:new Date(at), slot:'replay', enabled:true, scan:true, replay:true,
        symbols:['BTC'], target, loadScanFn: () => biasCandles(at, null, request, true) });
      return res.status(result.ok ? 200 : 502).json(result);
    }
    const expected = String(process.env.BIAS_CRON_SECRET || '');
    if (!expected) return res.status(503).json({ ok: false, error: 'bias_scheduler_not_configured' });
    const provided = String(req.headers?.['x-bias-cron-secret'] || '');
    const suppliedBytes = Buffer.from(provided), expectedBytes = Buffer.from(expected);
    if (suppliedBytes.length !== expectedBytes.length ||
        !timingSafeEqual(suppliedBytes, expectedBytes)) {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (req.method === 'GET' && req.query?.status === '1') {
      return res.status(200).json({ ok: true, ready, symbol: 'BTC', timeframe: '15m',
        renderer: biasRendererReady() ? 'resvg-wasm' : 'raster-fallback',
        target: { chat: target.chat, thread: target.thread }, schedule: '15m scan; 09:00 / 16:00 Europe/Istanbul' });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });
    if (!ready) return res.status(503).json({ ok: false, error: 'bias_delivery_not_configured' });
    const at = now(), minute = at.getUTCMinutes();
    if (minute % 15 >= 10) return res.status(200).json({ ok: true, skipped: 'outside_slot' });
    const slot = (minute < 15 && biasSlotFor(at)) ||
      new Date(at.getTime() + 10800000 - (minute % 15) * 60000).toISOString().slice(11,16);
    const day = new Date(at.getTime() + 3 * 3600000).toISOString().slice(0, 10);
    const id = 'bias_scheduled_' + day + '_' + slot.replace(':', '') + '_BTC';
    const base = process.env.SUPABASE_URL || 'https://fssrtlpjqbavzomynwmg.supabase.co';
    const key = process.env.SUPABASE_SERVICE_ROLE;
    const headers = { apikey: key, 'Content-Type': 'application/json',
      ...(key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }) };
    try {
      // Claim BEFORE Telegram side effects. Ambiguous interrupted sends are not
      // automatically retried: a second request cannot double-post the slot.
      const claim = await request(base + '/rest/v1/edu_shared', {
        method: 'POST', headers, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ id, data: { state: 'claimed', day, slot }, updated_at: at.toISOString() }),
      });
      if (claim.status === 409) return res.status(200).json({ ok: true, skipped: 'already_claimed', day, slot });
      if (!claim.ok) throw new Error('claim_failed');
      const rawEvidence = process.env.BIAS_M2_EVIDENCE?.trim();
      const evidence = rawEvidence ? JSON.parse(rawEvidence) : undefined;
      const result = await run({ now: at, slot, enabled: true, scan: true, evidence, symbols: ['BTC'], target });
      const saved = await request(base + '/rest/v1/edu_shared?id=eq.' + id, {
        method: 'PATCH', headers, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ data: { state: !result.ok ? 'failed' : result.sent?.length ? 'sent' : 'skipped', day, slot,
          skipped: result.skipped || [], flowUnavailable: !!result.flowUnavailable,
          sent: result.sent || [], errors: (result.errors || []).map(row => ({ symbol: row.symbol, error: row.error })) },
        updated_at: new Date().toISOString() }),
      });
      return res.status(result.ok ? 200 : 502).json({ ...result, recorded: saved.ok });
    } catch {
      return res.status(503).json({ ok: false, error: 'bias_schedule_failed', day, slot });
    }
  };
}

export default makeBiasScheduledHandler();
