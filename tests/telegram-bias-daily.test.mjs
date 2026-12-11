import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { biasSlotFor, biasTarget, biasSymbols, runBiasDaily } from '../lib/telegram-bias-daily.mjs';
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

test('daily slots are Istanbul 09:00 and 16:00, independent of host timezone', () => {
  assert.equal(biasSlotFor(new Date('2026-12-01T06:00:00Z')), '09:00');
  assert.equal(biasSlotFor(new Date('2026-12-01T07:00:00Z')), null);
  assert.equal(biasSlotFor(new Date('2026-12-01T13:00:00Z')), '16:00');
  assert.equal(biasSlotFor(new Date('2026-12-01T09:00:00Z')), null);
  assert.equal(biasSlotFor(new Date('2026-12-01T14:00:00Z')), null);
});

test('legacy workflow is manual only, so automation cannot duplicate its 09:00/16:00 posts', () => {
  const yaml = fs.readFileSync(new URL('../.github/workflows/bias-daily.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(yaml, /cron:/);
  assert.match(yaml, /BIAS_DAILY_ENABLED: \$\{\{ vars\.BIAS_DAILY_ENABLED \}\}/);
  assert.match(yaml, /BIAS_SYMBOLS: 'BTC'/);
  assert.match(yaml, /BIAS_CHAT_ID: \$\{\{ secrets\.BIAS_CHAT_ID \|\| secrets\.TG_CHAT_ID \}\}/);
  assert.match(yaml, /BIAS_THREAD: '4'/);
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
    enabled: true, slot: '10:00', target: { chat: '', thread: 4, ready: false },
    sendPhotoFn: async () => { throw new Error('must not send'); },
  });
  assert.equal(out.ok, false);
  assert.deepEqual(out.errors, [{ error: 'target_missing' }]);
});

test('scheduled M2 gate skips without a confirmed plan, even when forced', async () => {
  const out = await runBiasDaily({
    enabled: true, force: true, slot: '09:00', symbols: ['BTC'],
    requireM2: true, target: { chat: '@public', thread: 4, ready: true },
    getCandlesFn: async () => candles(), buildModelFn: () => model(),
    renderFn: () => assert.fail('must not render'),
    sendPhotoFn: async () => assert.fail('must not send'),
  });
  assert.equal(out.ok, true);
  assert.deepEqual(out.skipped, [{ symbol: 'BTC', reason: 'm2_not_confirmed' }]);
  assert.deepEqual(out.errors, []);
});

test('an oversized chart is skipped before Telegram upload', async () => {
  const calls = [];
  const out = await runBiasDaily({
    enabled: true, slot: '10:00', symbols: ['BTC'],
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
    target: { chat: '@public', thread: 4, ready: true },
    getCandlesFn: async () => candles(), buildModelFn: () => model(), renderFn: () => Buffer.from('x'),
    sendPhotoFn: async () => ({ ok: false, http: 400 }),
  });
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.errors, [{ symbol: 'BTC', error: 'telegram_rejected', http: 400 }]);
});
