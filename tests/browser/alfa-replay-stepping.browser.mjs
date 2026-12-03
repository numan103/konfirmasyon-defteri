// Deterministic replay stepping/playback regression for engine-timeframe bars.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(arg('playwright')));

const STEP_SECONDS = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400 };
const END = Math.floor(Date.parse('2026-11-20T12:00:00Z') / 1000);
const COUNT = 1800;
const barAt = (time, step) => {
  const i = Math.round((time - (END - (COUNT - 1) * step)) / step);
  const base = 100 + i / 100;
  const num = value => Number(value.toFixed(2));
  return { open: num(base), high: num(base + 1), low: num(base - 1), close: num(base + 0.2) };
};

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));

await page.addInitScript(() => {
  window.WebSocket = class {
    constructor() { this.readyState = 0; queueMicrotask(() => { this.readyState = 1; this.onopen?.({}); }); }
    close() { this.readyState = 3; this.onclose?.({}); }
    send() {}
  };
});

await page.route('**/api/v3/klines?**', async route => {
  const url = new URL(route.request().url());
  const step = STEP_SECONDS[url.searchParams.get('interval')] || 900;
  const hasStart = url.searchParams.has('startTime'), hasEnd = url.searchParams.has('endTime');
  const start = hasStart ? Number(url.searchParams.get('startTime')) : NaN;
  const end = hasEnd ? Number(url.searchParams.get('endTime')) : NaN;
  let rows = Array.from({ length: COUNT }, (_, i) => {
    const time = END - (COUNT - 1 - i) * step;
    const base = 100 + i / 100;
    return [time * 1000, base.toFixed(2), (base + 1).toFixed(2), (base - 1).toFixed(2), (base + 0.2).toFixed(2), String(10 + i % 7), time * 1000 + step * 1000 - 1, '0'];
  });
  if (hasStart) rows = rows.filter(row => row[0] >= start);
  if (hasEnd) rows = rows.filter(row => row[0] <= end);
  if (!hasStart) rows = rows.slice(-1000);
  await route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows) });
});

const state = () => page.evaluate(() => {
  const d = window.__alfaDebug;
  const bars = d.history;
  const last = bars.at(-1);
  return {
    interval: d.interval,
    replayTimeframe: d.replayTimeframe,
    length: bars.length,
    lastTime: last?.time,
    lastBar: last ? { time: last.time, open: last.open, high: last.high, low: last.low, close: last.close } : null,
    clock: d.replayClock,
    replayIndex: d.replayIndex,
    mode: document.body.classList.contains('replay-mode'),
    info: document.getElementById('replay-info')?.textContent || '',
    timeline: { value: Number(document.getElementById('replay-timeline')?.value), max: Number(document.getElementById('replay-timeline')?.max) }
  };
});

const startReplay = async timeframe => {
  await page.locator(`#timeframes [data-interval="${timeframe}"]`).click();
  await page.waitForFunction(tf => window.__alfaDebug.interval === tf, timeframe);
  await page.click('#lab-menu summary');
  await page.click('#replay-toggle');
  await page.click('#replay-quick-start');
  await page.waitForFunction(() => document.body.classList.contains('replay-mode'), null, { timeout: 30000 });
  await page.selectOption('#replay-speed', '1');
  const started = await state();
  assert.equal(started.replayTimeframe, timeframe, `engine must use the selected ${timeframe} timeframe`);
  assert.equal(started.interval, timeframe, `chart must display the selected ${timeframe} timeframe`);
  return started;
};

const stepOnce = async (step, previous) => {
  await page.click('#replay-next');
  await page.waitForFunction(({ length, lastTime, step }) => {
    const d = window.__alfaDebug;
    return d.history.length === length + 1 && d.history.at(-1)?.time === lastTime + step;
  }, { length: previous.length, lastTime: previous.lastTime, step }, { timeout: 10000 });
  const next = await state();
  assert.equal(next.clock, next.lastTime + step, 'replay clock must be the close of the visible candle');
  assert.equal(next.replayIndex, next.length, 'cursor index must count the visible candles');
  assert.equal(next.timeline.value, next.replayIndex, 'timeline must follow the visible candle');
  assert.ok(next.info.includes(new Date(next.clock * 1000).toISOString().slice(0, 19)), 'replay readout must follow the same candle');
  assert.deepEqual(next.lastBar, { ...barAt(next.lastTime, step), time: next.lastTime }, 'new candle must carry the expected OHLC/time');
  assert.ok(await page.evaluate(s => window.__alfaDebug.history.every(b => b.time + s <= window.__alfaDebug.replayClock), step), 'future candles must stay hidden');
  return next;
};

const collectPlayback = async (speed, expectedSteps) => {
  await page.evaluate(() => {
    window.__replaySamples = [];
    window.__replaySampler = setInterval(() => window.__replaySamples.push({
      t: performance.now(), length: window.__alfaDebug.history.length,
      last: window.__alfaDebug.history.at(-1)?.time, clock: window.__alfaDebug.replayClock
    }), 20);
  });
  const before = await state();
  await page.selectOption('#replay-speed', String(speed));
  const playHit = await page.locator('#replay-play').evaluate(button => {
    const r = button.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { receives: button.contains(hit), blockedBy: hit?.closest('.drawing-space')?.className || hit?.outerHTML?.slice(0, 200) };
  });
  assert.equal(playHit.receives, true, `Replay play must stay above the drawing rail: ${JSON.stringify(playHit)}`);
  await page.click('#replay-play');
  await page.waitForFunction(({ length, expectedSteps }) => window.__alfaDebug.history.length >= length + expectedSteps,
    { length: before.length, expectedSteps }, { timeout: 60000 });
  await page.click('#replay-pause');
  const samples = await page.evaluate(() => { clearInterval(window.__replaySampler); return window.__replaySamples; });
  const unique = [];
  for (const sample of samples) if (!unique.length || sample.last !== unique.at(-1).last) unique.push(sample);
  const advances = unique.slice(1).map((sample, i) => ({
    delta: sample.last - unique[i].last,
    dt: Math.round(sample.t - unique[i].t),
    clockDelta: sample.clock - unique[i].clock
  }));
  const after = await state();
  return { before, after, advances, samples: unique.length };
};

try {
  await page.goto((arg('url') || 'http://127.0.0.1:8787') + '/alfa-charts.html?debug=1');
  await page.waitForFunction(() => window.__alfaDebug?.history.length >= 900 && window.__alfaDebug.drawings.ready,
    null, { timeout: 60000 });

  const timing = {};
  for (const timeframe of ['15m', '1h', '4h']) {
    const step = STEP_SECONDS[timeframe];
    let current = await startReplay(timeframe);
    const manualTimes = [current.lastTime];
    for (let i = 0; i < 10; i++) {
      current = await stepOnce(step, current);
      manualTimes.push(current.lastTime);
    }
    assert.equal(new Set(manualTimes.map((time, i) => i ? time - manualTimes[i - 1] : step)).size, 1,
      `${timeframe}: ten manual steps must reveal ten consecutive bars`);

    const oneX = await collectPlayback(1, 20);
    assert.ok(oneX.advances.length >= 20, `${timeframe}: 1x playback must reveal at least 20 bars`);
    assert.ok(oneX.advances.every(a => a.delta === step), `${timeframe}: playback must never skip a bar ${JSON.stringify(oneX.advances)}`);
    assert.ok(oneX.advances.every(a => a.clockDelta === step), `${timeframe}: playback clock must advance one bar at a time`);
    const oneXMedian = oneX.advances.slice(0, 20).map(a => a.dt).sort((a, b) => a - b)[10];
    assert.ok(oneXMedian >= 650 && oneXMedian <= 1500, `${timeframe}: 1x tempo must be controlled (${oneXMedian}ms)`);

    const twoX = await collectPlayback(2, 10);
    assert.ok(twoX.advances.every(a => a.delta === step), `${timeframe}: 2x must keep one-bar steps`);
    const twoXMedian = twoX.advances.slice(0, 10).map(a => a.dt).sort((a, b) => a - b)[5];
    assert.ok(twoXMedian < oneXMedian * 0.8, `${timeframe}: 2x must be faster than 1x (${twoXMedian} vs ${oneXMedian}ms)`);
    timing[timeframe] = { oneXMedian, twoXMedian, playbackBars: oneX.advances.length };

    await page.click('#replay-play');
    await page.waitForFunction(length => window.__alfaDebug.history.length >= length + 2, twoX.after.length, { timeout: 10000 });
    await page.click('#replay-pause');
    const resumed = await state();
    await page.click('#replay-play');
    await page.waitForFunction(length => window.__alfaDebug.history.length >= length + 2, resumed.length, { timeout: 10000 });
    await page.click('#replay-pause');
    await page.click('#replay-exit');
    await page.waitForFunction(() => !document.body.classList.contains('replay-mode'));
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, manualSteps: 10, playbackBars: 20, timing }));
} finally {
  await browser.close();
}
