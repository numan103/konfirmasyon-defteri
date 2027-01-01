import test from 'node:test';
import assert from 'node:assert/strict';
import { biasCandles, scanReversal } from '../lib/telegram-bias-scan.mjs';
import { runBiasDaily } from '../lib/telegram-bias-daily.mjs';
import { biasBrushSvg } from '../lib/telegram-bias-brush-svg.mjs';

const step = 900000;
const at = Date.parse('2026-12-18T15:30Z');
const candles = [106,104,100,103,106,110,107,101,95,96,97,99,112,116,109,111].map((c,i,a) =>
  ({ t: at-(a.length-i)*step, o:i===12 ? 99 : c, c, h:c+1, l:i===12 ? 98 : c-1 }));
const reverse = b => ({ t:b.t, o:220-b.o, h:220-b.l, l:220-b.h, c:220-b.c });

test('Fib starts at the full leg extreme, not the internal pivot that set up the MSB', () => {
  const lead = [80,130,104,88,98].map((c,i)=>({
    t:candles[0].t-(5-i)*step,o:c,h:c+1,l:c-1,c
  }));
  const bars = [...lead,...candles];
  for (const input of [bars,bars.map(reverse)]) {
    const s = scanReversal(input,at);
    assert.equal(s.evidence.start.t,lead[3].t);
    assert.equal(s.evidence.swing.t,candles[5].t);
    assert.equal(s.evidence.end.t,candles[13].t);
    const sign = input === bars ? 1 : -1;
    assert.ok(Math.abs(s.levels.entry-(s.evidence.end.price-sign*30*.382))<1e-8);
    assert.ok(Math.abs(s.levels.stop-(s.evidence.end.price-sign*30*.805))<1e-8);
  }
});

test('0.382 watch uses the first knowable close, both directions, never backfills a fill', () => {
  for (const bars of [candles, candles.map(reverse)]) {
    assert.equal(scanReversal(bars, at-1), null);
    const s = scanReversal(bars, at);
    assert.equal(s.candidateOnly, true);
    assert.equal(s.knownAt, at);
    assert.equal(s.levels.direction, bars === candles ? 'long' : 'short');
    assert.equal(s.touched, true);
    assert.equal(s.retestWatch, true);
    assert.equal(scanReversal(bars.map((b,i) => i===15 ? {...b,c:s.levels.entry,l:Math.min(b.l,s.levels.entry),h:Math.max(b.h,s.levels.entry)} : b),at).retestWatch,false);
    assert.equal(s.evidence.swing.t, bars[5].t);
    assert.equal(s.msb.t, bars[12].t);
    assert.equal(scanReversal(bars.filter((_,i)=>i!==10), at), null);
  }
  assert.equal(scanReversal(candles.map((b,i)=>i===12 ? {...b,o:111} : b), at), null);
  assert.equal(scanReversal(candles.map((b,i)=>i===14 ? {...b,l:97} : b), at), null);
});

test('candidate is a photo with conditional levels, fresh flow and no order approval; same MSB posts once', async () => {
  const keys = new Set(), sent = [];
  const opts = { now:new Date(at+120000), enabled:true, slot:'18:30', symbols:['BTC'], scan:true,
    target:{ ready:true, chat:'@mock', thread:4 },
    loadScanFn: async () => ({ '15m':{candles} }),
    buildModelFn: () => ({ symbol:'BTC', timeframe:'15m', view:'compact', source:'test', bars:candles,
      price:111, lastClosedAt:at, ema:[], strategy:{approved:false}, htf:{h1:'aşağı',h4:'aşağı'}, bias:'bearish' }),
    collectPressureFn: async () => ({ pressureData:{at:at/1000,flowShare:.04,oiGrowthPct:2,priceChangePct:1,lsr:{ratio:1.1,markets:3}} }),
    claimDeliveryFn: async key => !keys.has(key) && !!keys.add(key),
    renderFn: model => {
      assert.equal(model.strategy.plan,null);
      assert.equal(model.strategy.approved,false);
      return Buffer.from(biasBrushSvg(model));
    },
    sendPhotoFn: async (img,text) => {
      sent.push([img.toString(),text]);
      return {ok:true,result:{chat:{username:'mock'},message_thread_id:4,message_id:7}};
    } };
  const first = await runBiasDaily(opts);
  assert.deepEqual(first.errors,[]);
  assert.equal((await runBiasDaily(opts)).skipped[0].reason,'already_claimed');
  assert.equal(sent.length,1);
  assert.match(sent[0][0],/0.805 stop/);
  assert.match(sent[0][0],/data-m2-brush/);
  assert.match(sent[0][0],/Yeniden test/);
  assert.match(sent[0][1],/Yeni giriş değil/);
  assert.match(sent[0][1],/Spot CVD\/hacim %4.*USD OI %2/);
  const none = { ...opts, loadScanFn:async()=>({'15m':{candles:[]}}), renderFn:()=>Buffer.from('png'),
    collectPressureFn:async()=>{ throw new Error('offline'); } };
  assert.equal((await runBiasDaily(none)).skipped[0].reason,'no_new_setup');
  const quiet = await runBiasDaily({...none,slot:'09:00'});
  assert.deepEqual(quiet.skipped, [{ symbol: 'BTC', reason: 'no_new_setup' }]);
  assert.equal(quiet.sent.length, 0);
  assert.equal(sent.length, 1, 'saat başı özeti kurulum olmadan kanala gönderilmez');

  const weekend = Date.parse('2026-12-19T15:30:00Z'); // Cumartesi 18:30 TSİ
  const holiday = await runBiasDaily({ ...opts, now: new Date(weekend + 120000), slot: '18:30',
    loadScanFn: async () => { throw new Error('must not load scan'); },
    sendPhotoFn: async () => { throw new Error('must not send'); } });
  assert.deepEqual(holiday.skipped, ['weekend']);
});

test('published BTC candidate levels are recorded for outcome tracking only on live public posts', async () => {
  const candidate = scanReversal(candles, at);
  assert.ok(candidate?.levels);
  const publishedMs = at + 120000;
  const baseOpts = { now:new Date(publishedMs), enabled:true, slot:'18:30', symbols:['BTC'], scan:true,
    target:{ ready:true, chat:'@alfatraderspublic', thread:4 },
    loadScanFn: async () => ({ '15m':{ candles, quote:{ at: publishedMs } } }),
    buildModelFn: () => ({ symbol:'BTC', timeframe:'15m', view:'compact', source:'test', bars:candles,
      price:111, lastClosedAt:at, ema:[], strategy:{approved:false}, htf:{h1:'aşağı',h4:'aşağı'}, bias:'bearish' }),
    collectPressureFn: async () => ({ pressureData:{at:at/1000,flowShare:.04,oiGrowthPct:2,priceChangePct:1,lsr:{ratio:1.1,markets:3}} }),
    claimDeliveryFn: async () => true,
    renderFn: () => Buffer.from('png'),
    sendPhotoFn: async () => ({ok:true,result:{chat:{username:'alfatraderspublic'},message_thread_id:4,message_id:2980,date:Math.floor(publishedMs/1000)}}),
  };
  const recorded = [];
  const recordSignalFn = async s => { recorded.push(s); return { ok: true }; };
  const live = await runBiasDaily({ ...baseOpts, recordSignalFn });
  assert.equal(live.errors.length, 0);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].messageId, 2980);
  assert.equal(recorded[0].dir, candidate.levels.direction);
  assert.equal(recorded[0].entry, candidate.levels.entry);
  assert.equal(recorded[0].stop, candidate.levels.stop);
  assert.equal(recorded[0].tp, candidate.levels.tp);
  assert.equal(recorded[0].signalAt, Math.floor(publishedMs / 1000) * 1000);

  await runBiasDaily({ ...baseOpts, replay: true, recordSignalFn });
  await runBiasDaily({ ...baseOpts, target: { ready: true, chat: '@mock', thread: 4 }, recordSignalFn });
  await runBiasDaily({ ...baseOpts, target: { ready: true, chat: '@alfatraderspublic', thread: 5 }, recordSignalFn });
  assert.equal(recorded.length, 1, 'replay, non-public chat and other topics never register public BTC tracking');
});

test('mixed exchange fallback is not used for fib anchors', async () => {
  await assert.rejects(biasCandles(at,async (_,tf)=>{
    const d={'15m':step,'1h':4*step,'4h':16*step}[tf];
    return {source:tf==='4h'?'other':'spot',candles:Array.from({length:64},(_,i)=>
      ({...candles[0],t:Math.floor(at/d)*d-(64-i)*d}))};
  },async()=>Response.error()),/mixed_candle_sources/);
});
