// Deterministic session appearance controls, SVG state and local persistence.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(arg('playwright')));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**/session-appearance-test.html', route => route.fulfill({ contentType: 'text/html', body: `
  <link rel="stylesheet" href="/assets/alfa-charts.css">
  <div id="host" style="width:900px;height:400px;position:relative"></div>
  <button id="open">Seans ayarları</button>
  <script type="module">
    import { SessionBoxesManager } from '/assets/alfa-session-boxes.mjs';
    const start = Date.UTC(2026, 0, 5) / 1000;
    const bars = Array.from({length:24}, (_,i) => ({time:start+i*3600,open:100,high:102,low:98,close:101}));
    const scale = { logicalToCoordinate: i => i*30, width: () => 900 };
    window.manager = new SessionBoxesManager({
      chart: { timeScale: () => scale },
      series: { priceToCoordinate: p => 300-p, getPane: () => ({getHeight: () => 400}) },
      host: document.getElementById('host'), getBars: () => bars, getInterval: () => '1h'
    });
    manager.setEnabled(true);
    document.getElementById('open').onclick = () => manager.openSettings();
  </script>` }));
const svgState = () => page.evaluate(() => ({
  labels: document.querySelectorAll('.session-boxes-overlay text').length,
  rects: [...document.querySelectorAll('.session-boxes-overlay rect')].map(r => ({
    fill: r.getAttribute('fill'), stroke: r.getAttribute('stroke'), radius: r.getAttribute('rx')
  }))
}));
try {
  await page.goto((arg('url') || 'http://127.0.0.1:8787') + '/session-appearance-test.html');
  await page.waitForFunction(() => window.manager && document.querySelectorAll('.session-boxes-overlay rect').length === 3);
  assert.equal((await svgState()).labels, 3);
  await page.click('#open');
  await page.uncheck('#sb-labels');
  await page.fill('#sb-radius', '9');
  for (const id of ['asia', 'london', 'ny']) await page.locator(`[data-sb-color="${id}"]`).fill('#123456');
  await page.click('#sb-apply');
  let state = await svgState();
  assert.equal(state.labels, 0, 'labels hide without disabling session boxes');
  assert.equal(state.rects.length, 3);
  assert.ok(state.rects.every(r => r.fill === '#123456' && r.stroke === '#123456' && r.radius === '9'));
  await page.reload();
  await page.waitForFunction(() => window.manager);
  assert.deepEqual(await svgState(), state, 'appearance survives reload');
  await page.click('#open');
  assert.equal(await page.isChecked('#sb-labels'), false);
  assert.equal(await page.inputValue('#sb-radius'), '9');
  await page.click('#sb-reset');
  state = await svgState();
  assert.equal(state.labels, 3);
  assert.ok(state.rects.every(r => r.radius === '0' && r.fill !== '#123456'));
  assert.deepEqual(errors, []);
  console.log('PASS session labels, colors, rounded corners, persistence and reset');
} finally { await browser.close(); }
