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
  const origin = arg('url') || 'http://127.0.0.1:8787';
  const rows = Array.from({ length: 1000 }, (_, i) =>
    [Date.UTC(2026, 11, 1) + i * 3600000, '100', '103', '98', '102', '10']);
  await page.route(/\/api\/v3\/klines\?/, route => route.fulfill({ json: rows }));
  await page.routeWebSocket(/binance/, socket => socket.close());
  await page.goto(origin + '/alfa-charts.html?debug=1');
  await page.waitForFunction(() => window.__alfaDebug?.history.length === 1000 && window.__alfaDebug.drawings.ready);
  await page.evaluate(() => window.__alfaDebug.studiesUI.remove('sessions'));
  assert.equal(await page.locator('.session-boxes-overlay rect').count(), 0);
  await page.click('#drawing-tools [data-group=shapes]');
  await page.click('.tool-flyout [data-tool=rectangle]');
  const plot = await page.locator('#chart').boundingBox();
  await page.mouse.click(plot.x + plot.width * .25, plot.y + plot.height * .3);
  await page.mouse.click(plot.x + plot.width * .60, plot.y + plot.height * .5);
  await page.locator('#drawing-selection input[aria-label="Çizgi rengi"]').fill('#ff00ff');
  await page.waitForFunction(() => window.__alfaDebug.drawings.history.doc.drawings.at(-1)?.color === '#ff00ff');
  const download = async () => {
    await page.click('#screenshot');
    const file = page.waitForEvent('download');
    await page.locator('[data-shot=download]').click();
    const stream = await (await file).createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks).toString('base64');
  };
  const plain = await download();
  await page.evaluate(() => {
    document.getElementById('study-legend').classList.add('legend-folded');
    window.__alfaDebug.studiesUI.add('sessions');
  });
  await page.locator('.session-boxes-overlay rect').first().waitFor();
  assert.ok(await page.locator('#study-legend [data-study-remove="sessions"]').isVisible());
  const withSessions = await download();
  const pixels = await page.evaluate(async images => {
    const toPixels = async image => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + image;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width; canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const [before, after] = await Promise.all(images.map(toPixels));
    let changed = 0, drawing = 0;
    for (let i = 0; i < before.length; i += 4) {
      if (before[i] !== after[i] || before[i + 1] !== after[i + 1] || before[i + 2] !== after[i + 2]) changed++;
      if (after[i] > after[i + 1] + 50 && after[i + 2] > after[i + 1] + 50) drawing++;
    }
    return { changed, drawing };
  }, [plain, withSessions]);
  assert.ok(pixels.changed > 1000, `downloaded PNG should contain session fills and outlines; changed ${pixels.changed} pixels`);
  assert.ok(pixels.drawing > 100, 'downloaded PNG should include the magenta rectangle');
  await page.locator('#study-legend [data-study-remove="sessions"]').click();
  assert.equal(await page.locator('.session-boxes-overlay rect').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS session appearance, legend controls, persistence and session pixels in PNG');
} finally { await browser.close(); }
