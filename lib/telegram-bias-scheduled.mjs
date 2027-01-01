import { timingSafeEqual } from 'node:crypto';
import { runBiasDaily, biasSlotFor, biasWeekend } from './telegram-bias-daily.mjs';
import { biasRendererReady } from './telegram-bias-wasm.mjs';
import { requestUser } from './auth.mjs';
import { biasCandles } from './telegram-bias-scan.mjs';
import { sendTelegramPhoto, editTelegramPhoto, deleteTelegramMessage, telegramChat, sendTelegram } from './telegram.mjs';
import { runBtcOutcomeTracking, computeBtcOutcome, bybitKlines, seedBtcSignals,
  btcSignalRowId, btcResultRowId } from './telegram-bias-outcome.mjs';

export function makeBiasScheduledHandler({ run = runBiasDaily, now = () => new Date(),
  authenticate = requestUser,
  sendPhoto = sendTelegramPhoto, editPhoto = editTelegramPhoto, deleteMessage = deleteTelegramMessage,
  sendText = sendTelegram,
  checkChat = telegramChat,
  trackBtcOutcomes = runBtcOutcomeTracking,
  computeOutcome = computeBtcOutcome,
  loadKlines = bybitKlines,
  seedSignals = seedBtcSignals,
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
      return res.status(200).json({ ok: true, ready, chartPhoto: true, chartEdit:true, chartResult:true, symbol: 'BTC', timeframe: '15m',
        renderer: biasRendererReady() ? 'resvg-wasm' : 'raster-fallback',
        target: { chat: target.chat, thread: target.thread }, schedule: 'weekday 15m scan; only on ready setup/flow Europe/Istanbul' });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });
    if (!ready) return res.status(503).json({ ok: false, error: 'bias_delivery_not_configured' });
    const at = now(), minute = at.getUTCMinutes();
    const edit = req.query?.chartPhoto === 'edit';
    const replyResult = req.query?.chartPhoto === 'result';
    const photo = edit || replyResult || req.query?.chartPhoto === '1';
    const textResult = req.query?.chartText === 'result';
    const outcomeRun = req.query?.btcOutcome === '1';
    const seedRun = req.query?.btcOutcome === 'seed';
    const day = new Date(at.getTime() + 3 * 3600000).toISOString().slice(0, 10);
    const base = process.env.SUPABASE_URL || 'https://fssrtlpjqbavzomynwmg.supabase.co';
    const key = process.env.SUPABASE_SERVICE_ROLE;
    const headers = { apikey: key, 'Content-Type': 'application/json',
      ...(String(key).startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }) };
    let btcOutcomes;
    if (!photo && !textResult) {
      try {
        btcOutcomes = await trackBtcOutcomes({ nowMs: at.getTime(), request, sendPhoto, base, headers });
      } catch {
        btcOutcomes = { ok: false, error: 'btc_outcome_tracking_failed' };
      }
      if (seedRun) {
        try {
          const seeded = await seedSignals(req.body?.signals, { request, base, headers, nowMs: at.getTime() });
          return res.status(200).json(seeded);
        } catch (error) {
          const invalid = /^invalid_seed/.test(String(error?.message || ''));
          return res.status(invalid ? 400 : 502).json({ ok: false, error: invalid ? error.message : 'seed_failed' });
        }
      }
      if (outcomeRun) return res.status(200).json({ ok: !!btcOutcomes?.ok, btcOutcomes });
      if (biasWeekend(at)) return res.status(200).json({ ok: true, skipped: 'weekend', day, btcOutcomes });
      if (minute % 15 >= 10) return res.status(200).json({ ok: true, skipped: 'outside_slot', day, btcOutcomes });
    } else if (!photo && textResult) {
      // Narrow, verified text status for terminal unfilled-before-entry BTC setups (never TP/STOP).
      const { symbol, text, replyTo } = req.body || {};
      if (symbol !== 'BTCUSDT' || !Number.isSafeInteger(replyTo) || replyTo <= 0 ||
          typeof text !== 'string' || text.length > 950 || !text.includes(symbol) ||
          !text.includes(`/4/${replyTo}`) || !text.includes('Takip senaryosu sonucu') ||
          !text.includes('Giriş olmadı'))
        return res.status(400).json({ ok: false, error: 'invalid_text_result' });
      try {
        const sigRes = await request(base + '/rest/v1/edu_shared?id=eq.' + btcSignalRowId(replyTo) + '&select=data',
          { method: 'GET', headers, signal: AbortSignal.timeout(8000) });
        if (!sigRes.ok) throw new Error('signal_lookup_failed');
        const sig = (await sigRes.json())[0]?.data;
        if (!sig || sig.state !== 'sent' || sig.symbol !== symbol || sig.thread !== target.thread ||
            sig.messageId !== replyTo || !['tracking', 'unfilled'].includes(sig.status))
          return res.status(409).json({ ok: false, error: 'text_target_mismatch' });
        const { outcome } = await computeOutcome(
          { dir: sig.dir, entry: sig.entry, stop: sig.stop, tp: sig.tp, signalAt: sig.signalAt }, at.getTime(),
          (intervalMin, fromMs, toMs) => loadKlines(intervalMin, fromMs, toMs, { nowMs: at.getTime(), request }));
        if (outcome.state !== 'unfilled' || !outcome.reason)
          return res.status(409).json({ ok: false, error: 'outcome_not_unfilled' });
        const chat = await checkChat(target.chat);
        if (!chat.is_forum || '@' + chat.username !== target.chat)
          return res.status(502).json({ ok: false, error: 'wrong_forum' });
        const claimId = btcResultRowId(replyTo);
        const claim = await request(base + '/rest/v1/edu_shared', {
          method: 'POST', headers, signal: AbortSignal.timeout(8000),
          body: JSON.stringify({ id: claimId, data: { state: 'claimed', symbol, replyTo, kind: 'unfilled_result' },
            updated_at: at.toISOString() }),
        });
        if (claim.status === 409) return res.status(200).json({ ok: true, skipped: 'already_claimed', replyTo });
        if (!claim.ok) throw new Error('claim_failed');
        const sent = await sendText(text, target.chat, target.thread, null, { replyTo, timeout: 20000 });
        const msg = sent?.result;
        if (!sent?.ok || !Number.isSafeInteger(msg?.message_id) || msg.message_thread_id !== target.thread ||
            '@' + msg.chat?.username !== target.chat || msg.reply_to_message?.message_id !== replyTo)
          return res.status(502).json({ ok: false, error: 'text_result_unconfirmed', telegramCode: sent?.error_code });
        await request(base + '/rest/v1/edu_shared?id=eq.' + encodeURIComponent(claimId), {
          method: 'PATCH', headers, signal: AbortSignal.timeout(8000),
          body: JSON.stringify({ data: { state: 'sent', symbol, replyTo, messageId: msg.message_id,
            kind: 'unfilled_result', outcomeReason: outcome.reason }, updated_at: now().toISOString() }),
        });
        await request(base + '/rest/v1/edu_shared?id=eq.' + btcSignalRowId(replyTo), {
          method: 'PATCH', headers, signal: AbortSignal.timeout(8000),
          body: JSON.stringify({ data: { ...sig, status: 'unfilled_notified', resultMessageId: msg.message_id,
            unfilledReason: outcome.reason }, updated_at: now().toISOString() }),
        }).catch(() => null);
        return res.status(200).json({ ok: true, state: 'sent', symbol, replyTo, messageId: msg.message_id,
          result: 'unfilled', thread: target.thread });
      } catch {
        return res.status(503).json({ ok: false, error: 'text_result_failed' });
      }
    }
    const slot = (minute < 15 && biasSlotFor(at)) ||
      new Date(at.getTime() + 10800000 - (minute % 15) * 60000).toISOString().slice(11,16);
    const { symbol, caption, png, chartAt } = photo ? req.body || {} : {};
    let image;
    if (photo) {
      if (typeof symbol !== 'string' || !/^[A-Z0-9]{1,16}USDT$/.test(symbol) ||
          typeof caption !== 'string' || !caption.includes(symbol) || caption.length > 950 ||
          !Number.isSafeInteger(chartAt) || chartAt > +at || +at-chartAt > 3600000 ||
          typeof png !== 'string' || png.length > 1000000 || !png.startsWith('iVBORw0KGgo'))
        return res.status(400).json({ ok:false, error:'invalid_chart' });
      if (replyResult && symbol === 'BTCUSDT' &&
          (!caption.includes(`/4/${req.body.replyTo}`) || !caption.includes('Takip senaryosu sonucu')))
        return res.status(400).json({ ok:false, error:'invalid_result_caption' });
      image = Buffer.from(png, 'base64');
      if (image.length < 32 || image.readUInt32BE(16) > 4096 || image.readUInt32BE(20) > 4096)
        return res.status(400).json({ ok:false, error:'invalid_png' });
      if (replyResult && (!Number.isSafeInteger(req.body.replyTo) || req.body.replyTo <= 0))
        return res.status(400).json({ ok:false, error:'invalid_reply_to' });
    }
    const id = photo ? (replyResult
      ? (symbol === 'BTCUSDT' ? btcResultRowId(req.body.replyTo) : `bias_result_${day}_${symbol}_${req.body.replyTo}`)
      : `bias_chart_${day}_${symbol}`)
      : 'bias_scheduled_' + day + '_' + slot.replace(':', '') + '_BTC';
    try {
      if (photo) {
        const chat = await checkChat(target.chat);
        if (!chat.is_forum || '@'+chat.username !== target.chat)
          return res.status(502).json({ok:false,error:'wrong_forum'});
        if (replyResult) {
          const lookup = await request(base + '/rest/v1/edu_shared?id=like.' +
            encodeURIComponent('bias_chart_%_' + symbol) + '&select=data&order=updated_at.desc&limit=20',
            { method:'GET', headers, signal:AbortSignal.timeout(8000) });
          if (!lookup.ok) throw new Error('reply_lookup_failed');
          const rows = await lookup.json();
          let original = rows.find(r => r.data?.state === 'sent' && r.data?.symbol === symbol &&
            r.data?.thread === target.thread && r.data?.messageId === req.body.replyTo);
          if (!original && symbol === 'BTCUSDT') {
            const sigLookup = await request(base + '/rest/v1/edu_shared?id=eq.' +
              btcSignalRowId(req.body.replyTo) + '&select=data',
              { method:'GET', headers, signal:AbortSignal.timeout(8000) });
            if (!sigLookup.ok) throw new Error('reply_lookup_failed');
            const sig = (await sigLookup.json())[0]?.data;
            if (sig?.state === 'sent' && sig.symbol === symbol && sig.thread === target.thread &&
                sig.messageId === req.body.replyTo) original = { data: sig };
          }
          if (!original) return res.status(409).json({ok:false,error:'reply_target_mismatch'});
        }
        if (edit) {
          const editReplyTo = req.body.replyTo;
          const isResultEdit = editReplyTo !== undefined;
          if (isResultEdit && (!Number.isSafeInteger(editReplyTo) || editReplyTo <= 0 ||
              !caption.includes(`/4/${editReplyTo}`) || !caption.includes('Takip senaryosu sonucu')))
            return res.status(400).json({ok:false,error:'invalid_result_edit'});
          let rowId = id, old;
          if (isResultEdit) {
            const lookup = await request(base+'/rest/v1/edu_shared?id=like.' +
              encodeURIComponent(`bias_result_%_${symbol}_${editReplyTo}`) + '&select=id,data&order=updated_at.desc&limit=5',
              {method:'GET',headers,signal:AbortSignal.timeout(8000)});
            if (!lookup.ok) throw new Error('lookup_failed');
            const row = (await lookup.json()).find(r => r.data?.state==='sent' && r.data.symbol===symbol &&
              r.data.thread===target.thread && r.data.replyTo===editReplyTo &&
              Number.isSafeInteger(r.data.messageId) && r.data.messageId===req.body.messageId);
            if (!row) return res.status(409).json({ok:false,error:'result_chart_mismatch'});
            rowId = row.id;
            old = row.data;
          } else {
            const lookup = await request(base+'/rest/v1/edu_shared?id=eq.'+id+'&select=data',
              {method:'GET',headers,signal:AbortSignal.timeout(8000)});
            if (!lookup.ok) throw new Error('lookup_failed');
            old = (await lookup.json())[0]?.data;
          }
          if (!isResultEdit && (old?.state!=='sent' || old.symbol!==symbol || old.thread!==target.thread ||
              !Number.isSafeInteger(old.messageId) || old.messageId!==req.body.messageId))
            return res.status(409).json({ok:false,error:'chart_mismatch'});
          const result = await editPhoto(image,caption,chat.id,old.messageId,target.thread);
          if (isResultEdit) {
            // Result edits never repost or delete: a missing/ambiguous message stays untouched.
            if (!result.ok || result.result?.message_id!==old.messageId ||
                result.result?.message_thread_id!==target.thread || !result.result?.photo?.length ||
                '@'+result.result?.chat?.username!==target.chat || result.result?.caption!==caption)
              return res.status(502).json({ok:false,error:'result_edit_unconfirmed',
                telegramCode:result.error_code,
                telegramError:typeof result.description==='string'?result.description.slice(0,200):undefined});
            await request(base+'/rest/v1/edu_shared?id=eq.'+encodeURIComponent(rowId), {
              method:'PATCH',headers,signal:AbortSignal.timeout(8000),
              body:JSON.stringify({data:{...old,chartAt},updated_at:now().toISOString()})
            }).catch(()=>null);
            return res.status(200).json({ok:true,state:'edited',symbol,messageId:result.result.message_id,
              thread:result.result.message_thread_id,replyTo:editReplyTo});
          }
          if (!result.ok && result.error_code===400 &&
              /message to edit not found/i.test(String(result.description||''))) {
            const sent = await sendPhoto(image,caption,target.chat,target.thread,{filename:`${symbol}.png`});
            const fresh = sent.result;
            if (!sent.ok || !fresh?.message_id || fresh.message_thread_id!==target.thread ||
                !fresh.photo?.length || '@'+fresh.chat?.username!==target.chat)
              return res.status(502).json({ok:false,error:'replacement_unconfirmed',telegramCode:sent.error_code,
                telegramError:typeof sent.description==='string'?sent.description.slice(0,200):undefined});
            await deleteMessage(chat.id,old.messageId,target.thread).catch(()=>null);
            const data = {state:'sent',symbol,chartAt,messageId:fresh.message_id,thread:target.thread,
              replacedFrom:old.messageId};
            const saved = await request(base+'/rest/v1/edu_shared?id=eq.'+id, {
              method:'PATCH',headers,signal:AbortSignal.timeout(8000),
              body:JSON.stringify({data,updated_at:now().toISOString()})
            }).catch(()=>null);
            return res.status(200).json({ok:true,...data,state:'replaced',recorded:!!saved?.ok});
          }
          const msg = result.result;
          if (!result.ok || msg?.message_id!==old.messageId || msg.message_thread_id!==target.thread ||
              !msg.photo?.length || '@'+msg.chat?.username!==target.chat || msg.caption!==caption)
            return res.status(502).json({ok:false,error:'edit_unconfirmed',telegramCode:result.error_code,
              telegramError:typeof result.description==='string'?result.description.slice(0,200):undefined});
          return res.status(200).json({ok:true,state:'edited',symbol,messageId:msg.message_id,thread:msg.message_thread_id});
        }
      }
      // Claim BEFORE Telegram side effects. Ambiguous interrupted sends are not
      // automatically retried: a second request cannot double-post the slot.
      const claim = await request(base + '/rest/v1/edu_shared', {
        method: 'POST', headers, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ id, data: { state: 'claimed', day, slot }, updated_at: at.toISOString() }),
      });
      if (claim.status === 409) return res.status(200).json({ ok: true, skipped: 'already_claimed', day, slot,
        ...(btcOutcomes ? { btcOutcomes } : {}) });
      if (!claim.ok) throw new Error('claim_failed');
      if (photo) {
        const sent = await sendPhoto(image, caption, target.chat, target.thread,
          { filename:`${symbol}.png`, ...(replyResult ? { replyTo: req.body.replyTo } : {}) });
        const msg = sent.result;
        if (!sent.ok || !msg?.message_id || !msg.photo?.length ||
            msg.message_thread_id !== target.thread || '@'+msg.chat?.username !== target.chat ||
            (replyResult && msg.reply_to_message?.message_id !== req.body.replyTo))
          return res.status(502).json({ok:false,error:'chart_unconfirmed',telegramCode:sent.error_code});
        const data = {state:'sent',symbol,chartAt,messageId:msg.message_id,thread:target.thread,
          ...(replyResult ? { replyTo: req.body.replyTo, kind: 'tp_result' } : {})};
        const saved = await request(base+'/rest/v1/edu_shared?id=eq.'+id, {
          method:'PATCH',headers,signal:AbortSignal.timeout(8000),
          body:JSON.stringify({data,updated_at:now().toISOString()})
        }).catch(()=>null);
        if (replyResult && symbol === 'BTCUSDT') {
          try {
            const sigRes = await request(base + '/rest/v1/edu_shared?id=eq.' +
              btcSignalRowId(req.body.replyTo) + '&select=data',
              { method:'GET', headers, signal:AbortSignal.timeout(8000) });
            const sig = sigRes.ok ? (await sigRes.json())[0]?.data : null;
            if (sig) await request(base + '/rest/v1/edu_shared?id=eq.' + btcSignalRowId(req.body.replyTo), {
              method:'PATCH',headers,signal:AbortSignal.timeout(8000),
              body:JSON.stringify({ data: { ...sig, status: caption.includes('TP oldu') ? 'tp' : 'stop',
                resultMessageId: msg.message_id }, updated_at: now().toISOString() }),
            }).catch(() => null);
          } catch { /* ledger already holds the atomic result claim */ }
        }
        return res.status(200).json({ok:true,...data,recorded:!!saved?.ok});
      }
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
      return res.status(result.ok ? 200 : 502).json({ ...result, recorded: saved.ok,
        ...(btcOutcomes ? { btcOutcomes } : {}) });
    } catch {
      return res.status(503).json({ ok: false, error: 'bias_schedule_failed', day, slot });
    }
  };
}

export default makeBiasScheduledHandler();
