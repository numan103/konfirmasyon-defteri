import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { biasSlotFor, biasWeekend, biasTarget, biasSymbols, runBiasDaily } from '../lib/telegram-bias-daily.mjs';
import { coinalyzePressure } from '../lib/coinalyze.mjs';
import { biasDailyCaption } from '../lib/telegram-bias-chart.mjs';

const ENV_KEYS = ['TG_BOT_TOKEN', 'TG_CHAT_ID', 'TG_THREAD', 'BIAS_CHAT_ID', 'BIAS_THREAD', 'BIAS_DAILY_ENABLED', 'BIAS_SYMBOLS', 'BIAS_SLOT', 'BIAS_FORCE'];
function withEnv(t, values) {
  const saved = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]));
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, values);
  t.after(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });
}
const model = () => ({
  symbol: 'BTC', bias: 'bullish', price: 100000, upper: 101200, lower: 98750,
  upperTf: '1H', lowerTf: '1H', source: 'Binance', recentEvent: null,
  scenarios: {
    long: { condition: 'Üst referans geri kazanılıp korunursa' },
    short: { condition: 'Alt referans kaybedilip tepki satılırsa' },
  },
});
const candles = symbol => ({ at: Date.now(), source: 'Binance', candles: [{ t: 1, o: 1, h: 1, l: 1, c: 1, v: 1 }] });

test('pressure requires fresh flow, price agreement and meaningful OI growth; crowding is context', () => {
  const now = Date.parse('2026-12-01T12:05:00Z');
  const data = { at: now / 1000 - 300, priceChangePct: -2, flowShare: -.06,
    oiGrowthPct: 2, lsr: { ratio: 1.4, markets: 3 } };
  assert.equal(coinalyzePressure(data, now)?.direction, 'short');
  assert.equal(coinalyzePressure({ ...data, flowShare: .06 }, now), null);
  assert.equal(coinalyzePressure({ ...data, oiGrowthPct: -.5 }, now), null);
  assert.equal(coinalyzePressure({ ...data, at: data.at - 7200 }, now), null);
  assert.equal(coinalyzePressure({ ...data, lsr: null }, now), null);
});

test('daily slots are Istanbul 09:00 and 16:00, independent of host timezone', () => {
  assert.equal(biasSlotFor(new Date('2026-12-01T06:00:00Z')), '09:00');
  assert.equal(biasSlotFor(new Date('2026-12-01T07:00:00Z')), null);
  assert.equal(biasSlotFor(new Date('2026-12-01T13:00:00Z')), '16:00');
  assert.equal(biasSlotFor(new Date('2026-12-01T09:00:00Z')), null);
  assert.equal(biasSlotFor(new Date('2026-12-01T14:00:00Z')), null);
});

test('weekend is Saturday and Sunday in Istanbul time, regardless of UTC day', () => {
  assert.equal(biasWeekend(new Date('2026-12-18T20:59:00Z')), false); // Cuma 23:59 TSİ
  assert.equal(biasWeekend(new Date('2026-12-18T21:00:00Z')), true); // Cumartesi 00:00 TSİ
  assert.equal(biasWeekend(new Date('2026-12-20T20:59:00Z')), true); // Pazar 23:59 TSİ
  assert.equal(biasWeekend(new Date('2026-12-20T21:00:00Z')), false); // Pazartesi 00:00 TSİ
});

test('weekend bias is skipped even when forced, without fetching or sending', async () => {
  const calls = [];
  const out = await runBiasDaily({
    enabled: true, force: true, slot: '09:00',
    now: new Date('2026-12-20T06:00:00Z'), // Pazar 09:00 TSİ
    symbols: ['BTC'],
    target: { chat: '@public', thread: 4, ready: true },
    getCandlesFn: async () => { throw new Error('must not fetch'); },
    sendPhotoFn: async (...args) => { calls.push(args); return { ok: true }; },
  });
  assert.equal(out.ok, true);
  assert.deepEqual(out.skipped, ['weekend']);
  assert.equal(calls.length, 0);
});

test('legacy workflow is manual only, so automation cannot duplicate its 09:00/16:00 posts', () => {
  const yaml = fs.readFileSync(new URL('../.github/workflows/bias-daily.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(yaml, /cron:/);
  assert.match(yaml, /BIAS_DAILY_ENABLED: \$\{\{ vars\.BIAS_DAILY_ENABLED \}\}/);
  assert.match(yaml, /COINALYZE_API_KEY: \$\{\{ secrets\.COINALYZE_API_KEY \}\}/);
  assert.match(yaml, /SUPABASE_SERVICE_ROLE: \$\{\{ secrets\.SUPABASE_SERVICE_ROLE \}\}/);
  assert.match(yaml, /run: node scripts\/bias-daily\.mjs/);
});

test('target prefers the bias override, falls back to public charts, and leaks no token', t => {
  withEnv(t, { TG_BOT_TOKEN: 'token', TG_CHAT_ID: '@public', TG_THREAD: '434' });
  assert.deepEqual(biasTarget(), { chat: '@public', thread: 4, ready: true });
  process.env.BIAS_CHAT_ID = '@charts';
  process.env.BIAS_THREAD = '434';
  assert.deepEqual(biasTarget(), { chat: '@charts', thread: 434, ready: true });
  delete process.env.TG_BOT_TOKEN;
  assert.equal(biasTarget().ready, false);
  assert.ok(!JSON.stringify(biasTarget()).includes('token'));
});

test('symbols are limited to two supported pairs and never invent others', () => {
  assert.deepEqual(biasSymbols('btc, eth, SOL, XAUUSD'), ['BTC', 'ETH']);
  assert.deepEqual(biasSymbols('sol'), ['BTC']);
  assert.deepEqual(biasSymbols('xauusd'), ['XAUUSD']);
});

test('caption states the observed bias and both conditions without target claims', () => {
  const text = biasDailyCaption(model(), { slot: '10:00' });
  assert.match(text, /Bias · BTCUSDT · 10:00 TSİ/);
  assert.match(text, /YUKARI EĞİLİM/);
  assert.match(text, /Üst referans 101\.200/);
  assert.match(text, /Alt referans 98\.750/i);
  assert.match(text, /Yeşil koşul/);
  assert.match(text, /Kırmızı koşul/);
  assert.match(text, /Şematik görsel/);
  assert.match(text, /Yatırım tavsiyesi değildir/);
  assert.doesNotMatch(text, /\bTP\b|hedef fiyat|kazanç garantisi/i);
  assert.match(biasDailyCaption({ ...model(), bias: 'mixed' }), /KARIŞIK/);
});

test('disabled posting is a dry run and sends nothing', async () => {
  const calls = [];
  const out = await runBiasDaily({
    enabled: false, now: new Date('2026-12-01T07:00:00Z'),
    target: { chat: '@public', thread: 4, ready: true },
    sendPhotoFn: async (...args) => { calls.push(args); return { ok: true }; },
  });
  assert.equal(out.dryRun, true);
  assert.deepEqual(out.skipped, ['disabled']);
  assert.equal(calls.length, 0);
});

test('enabled posting sends one captioned photo per symbol to the configured target', async () => {
  const calls = [];
  const out = await runBiasDaily({
    enabled: true, slot: '10:00', now: new Date('2026-12-01T07:00:00Z'),
    symbols: ['BTC', 'ETH'],
    target: { chat: '@public', thread: 4, ready: true },
    getCandlesFn: async () => candles(),
    buildModelFn: ({ symbol }) => ({ ...model(), symbol }),
    renderFn: () => Buffer.from('png-bytes'),
    sendPhotoFn: async (...args) => { calls.push(args); return { ok: true, result: { message_id: calls.length } }; },
  });
  assert.equal(out.ok, true);
  assert.equal(out.sent.length, 2);
  assert.deepEqual(out.sent.map(item => item.symbol), ['BTC', 'ETH']);
  assert.equal(calls.length, 2);
  for (const [photo, caption, chat, thread, options] of calls) {
    assert.equal(Buffer.isBuffer(photo), true);
    assert.match(caption, /Bias/);
    assert.equal(chat, '@public');
    assert.equal(thread, 4);
    assert.equal(options.filename, 'alfa-bias.png');
  }
  assert.match(calls[0][1], /BTCUSDT/);
  assert.match(calls[1][1], /ETHUSDT/);
});

test('outside the scheduled window nothing is sent unless forced', async () => {
  const calls = [];
  const common = {
    enabled: true, now: new Date('2026-12-01T09:00:00Z'), target: { chat: '@public', thread: 4, ready: true },
    getCandlesFn: async () => candles(), buildModelFn: () => model(), renderFn: () => Buffer.from('x'),
    sendPhotoFn: async (...args) => { calls.push(args); return { ok: true }; },
  };
  const skipped = await runBiasDaily(common);
  assert.deepEqual(skipped.skipped, ['outside_slot']);
  assert.equal(calls.length, 0);
  const forced = await runBiasDaily({ ...common, force: true });
  assert.equal(forced.ok, true);
  assert.equal(calls.length, 1);
});

test('a missing target fails closed before any network send', async () => {
  const out = await runBiasDaily({
    enabled: true, slot: '10:00', now: new Date('2026-12-01T07:00:00Z'),
    target: { chat: '', thread: 4, ready: false },
    sendPhotoFn: async () => { throw new Error('must not send'); },
  });
  assert.equal(out.ok, false);
  assert.deepEqual(out.errors, [{ error: 'target_missing' }]);
});

test('scheduled M2 gate skips without a confirmed plan, even when forced', async () => {
  const out = await runBiasDaily({
    enabled: true, force: true, slot: '09:00', symbols: ['BTC'],
    now: new Date('2026-12-01T06:00:00Z'),
    requireM2: true, target: { chat: '@public', thread: 4, ready: true },
    getCandlesFn: async () => candles(), buildModelFn: () => model(),
    renderFn: () => assert.fail('must not render'),
    sendPhotoFn: async () => assert.fail('must not send'),
  });
  assert.equal(out.ok, true);
  assert.deepEqual(out.skipped, [{ symbol: 'BTC', reason: 'm2_not_confirmed' }]);
  assert.deepEqual(out.errors, []);
});

test('verified public pressure posts once without pretending it is a 0.382 entry', async () => {
  const now = new Date('2026-12-01T12:05:00Z');
  const claimed = new Set();
  const posts = [];
  const common = {
    now, enabled: true, force: true, requirePressure: true, symbols: ['BTC'],
    target: { chat: '@alfatraderspublic', thread: 4, ready: true },
    getCandlesFn: async () => candles(), buildModelFn: () => model(),
    collectPressureFn: async () => ({ pressureData: { at: now.getTime() / 1000 - 300,
      priceChangePct: 2, flowShare: .06, oiGrowthPct: 2, lsr: { ratio: 1.4, markets: 3 } } }),
    claimDeliveryFn: async id => {
      if (claimed.has(id)) return false;
      claimed.add(id);
      return true;
    },
    renderFn: () => Buffer.from('png'),
    sendPhotoFn: async (_photo, caption, chat, thread) => {
      posts.push({ caption, chat, thread });
      return { ok: true, result: { message_id: 42, chat: { username: 'alfatraderspublic' }, message_thread_id: 4 } };
    },
  };
  assert.deepEqual((await runBiasDaily(common)).sent, [{ symbol: 'BTC', messageId: 42 }]);
  assert.equal((await runBiasDaily(common)).skipped[0].reason, 'already_claimed');
  const mismatch = await runBiasDaily({ ...common, buildModelFn: () => ({ ...model(), bias: 'bearish' }) });
  assert.equal(mismatch.skipped[0].reason, 'pressure_not_confirmed');
  assert.equal(posts.length, 1);
  assert.equal(posts[0].chat, '@alfatraderspublic');
  assert.equal(posts[0].thread, 4);
  assert.match(posts[0].caption, /İşlem sinyali değil/);
  assert.match(posts[0].caption, /CVD.*OI/s);
  const m2 = { ...model(), strategy: { approved: true, plan: {
    msb: { t: 123 }, levels: { direction: 'long', entry: 100, stop: 96, tp: 110 },
  } } };
  const picked = await runBiasDaily({ ...common, requireM2: true, buildModelFn: () => m2 });
  assert.equal(picked.sent[0].messageId, 42);
  assert.match(posts[1].caption, /0\.382.*Limit bekliyor/);
  assert.match(posts[1].caption, /Giriş 100,00.*Stop 96,00.*Hedef 110,00/);
  const wrongTopic = await runBiasDaily({ ...common, claimDeliveryFn: async () => true,
    sendPhotoFn: async () => ({ ok: true, result: { message_id: 43, chat: { username: 'alfatraderspublic' }, message_thread_id: 434 } }) });
  assert.equal(wrongTopic.ok, false);
  assert.deepEqual(wrongTopic.sent, []);
});

test('an oversized chart is skipped before Telegram upload', async () => {
  const calls = [];
  const out = await runBiasDaily({
    enabled: true, slot: '10:00', symbols: ['BTC'],
    now: new Date('2026-12-01T07:00:00Z'),
    target: { chat: '@public', thread: 4, ready: true },
    getCandlesFn: async () => candles(), buildModelFn: () => model(),
    renderFn: () => Buffer.alloc(2 * 1024 * 1024 + 1),
    sendPhotoFn: async (...args) => { calls.push(args); return { ok: true }; },
  });
  assert.equal(out.ok, false);
  assert.equal(calls.length, 0);
  assert.deepEqual(out.errors, [{ symbol: 'BTC', error: 'chart_too_large' }]);
});

test('one broken symbol does not block the other and rejected sends are reported', async () => {
  const calls = [];
  const out = await runBiasDaily({
    enabled: true, slot: '16:00', symbols: ['BTC', 'ETH'],
    now: new Date('2026-12-01T13:00:00Z'),
    target: { chat: '@public', thread: 4, ready: true },
    getCandlesFn: async symbol => symbol === 'BTC' ? { candles: null } : candles(),
    buildModelFn: ({ symbol }) => ({ ...model(), symbol }),
    renderFn: () => Buffer.from('x'),
    sendPhotoFn: async (...args) => { calls.push(args); return { ok: true }; },
  });
  assert.equal(out.ok, true);
  assert.equal(out.sent.length, 1);
  assert.equal(out.sent[0].symbol, 'ETH');
  assert.deepEqual(out.errors, [{ symbol: 'BTC', error: 'candles_missing' }]);

  const rejected = await runBiasDaily({
    enabled: true, slot: '16:00', symbols: ['BTC'],
    now: new Date('2026-12-01T13:00:00Z'),
    target: { chat: '@public', thread: 4, ready: true },
    getCandlesFn: async () => candles(), buildModelFn: () => model(), renderFn: () => Buffer.from('x'),
    sendPhotoFn: async () => ({ ok: false, http: 400 }),
  });
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.errors, [{ symbol: 'BTC', error: 'telegram_rejected', http: 400 }]);
});
