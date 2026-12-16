// Anonymous, synthetic candles. Capture resting controls and exercise real brush gestures.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const arg = key => process.argv.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3);
const origin = arg('url') || 'http://127.0.0.1:8788';
const dir = resolve(arg('shots') || '.qa-reports/controls');
await mkdir(dir, { recursive: true });
const { chromium } = await import(pathToFileURL(resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({ executablePath: arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
try {
  for (const [width, height, phone] of [[1440,900,false], [1024,768,false], [390,844,true], [844,390,true]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
    const prefix = `${dir}/${width}`;
    page.setDefaultTimeout(10000);
    await page.addInitScript(() => {
      window.WebSocket = class { close() {} send() {} };
    });
    await page.route('**/api/v3/klines?**', route => {
      const step = 3600000;
      const now = Math.floor(Date.now() / step) * step;
      const params = new URL(route.request().url()).searchParams;
      const end = Number(params.get('endTime') || now);
      const rows = Array.from({ length: 2500 }, (_, i) => {
        const t = now - (2499 - i) * step;
        const p = 80000 + Math.round(500 * Math.sin(i / 12));
        return [t, String(p), String(p+60), String(p-60), String(p+30), '100', t+step-1, '0', 20, '40', '0', '0'];
      }).filter(row => row[0] <= end && row[0] >= Number(params.get('startTime')));
      return route.fulfill({ json: rows.slice(-Number(params.get('limit') || 1000)) });
    });
    await page.goto(`${origin}/alfa-charts.html?debug=1&interval=1h`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__alfaDebug?.drawings?.ready && document.querySelector('#chart-loading')?.hidden);
    const controls = await page.evaluate(() => [...document.querySelectorAll('button,[role="button"],select,a[href]')]
      .filter(el => el.checkVisibility({checkVisibilityCSS:true}) && el.offsetWidth && el.offsetHeight)
      .map(el => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
        return { id: el.id || el.dataset.tool || el.className, name: el.getAttribute('aria-label') || el.title || el.innerText.trim(),
          rect: [r.x,r.y,r.width,r.height].map(Math.round), disabled: !!el.disabled, center: el.contains(hit),
          interceptedBy: hit?.closest('button,a,[id]')?.id || null };
      }));
    await writeFile(`${prefix}.json`, JSON.stringify(controls, null, 2));
    await page.screenshot({ path: `${prefix}.png` });
    const reachable = controls.filter(c => c.center && !c.disabled);
    console.log(width, 'center hits', reachable.length, 'small', reachable.filter(c => Math.min(...c.rect.slice(2)) < (phone ? 44 : 24)).length,
      'brand overlap', controls.filter(c => !c.center && c.interceptedBy === 'chart-brand-bl').map(c => c.name));
    if (phone) {
      await page.tap('#mobile-draw-fab-button');
      await page.locator('#mobile-all-tools [data-tool="brush"]:visible').waitFor();
      await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished.catch(() => {}))));
      await page.screenshot({ path: `${prefix}-tools.png` });
      await page.tap('#mobile-all-tools [data-tool="brush"]:visible');
    } else {
      assert.ok(await page.locator('#chart-brand-bl').evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }));
      assert.equal(controls.filter(c => !c.center && c.interceptedBy === 'chart-brand-bl').length, 0);
      const before = page.url();
      const checkRanges = async () => {
        for (const range of ['86400','432000','2592000','7776000','all']) {
          const preset = page.locator(`.chart-navigation [data-range="${range}"]`);
          await preset.click();
          await page.waitForFunction(r => document.querySelector(`.chart-navigation [data-range="${r}"]`)?.ariaPressed === 'true', range);
          assert.equal(page.url(), before);
          const {span, loaded} = await page.evaluate(async () => {
            await new Promise(requestAnimationFrame);
            const debug = window.__alfaDebug;
            const {from,to} = debug.chart.timeScale().getVisibleRange();
            const bars = debug.drawings.getBars();
            return {span:to-from, loaded:bars.at(-1).time-bars[0].time};
          });
          assert.ok(Math.abs(span - (range === 'all' ? loaded : Number(range))) <= 3600, `${width} ${range}: ${span}/${loaded}`);
        }
      };
      await checkRanges();
      await page.locator('#watchlist-resize').press('ArrowLeft');
      await page.waitForFunction(() => document.querySelector('#watchlist').offsetWidth > 300);
      await checkRanges();
      await page.click('#right-mode-watch');
      await page.waitForSelector('.workspace.no-list');
      await checkRanges();
      await page.click('#right-mode-watch');
      await page.click('.chart-navigation [data-range="432000"]');
      await page.click('#drawing-tools [data-group="shapes"]');
      await page.click('.tool-flyout [data-tool="brush"]');
    }
    const chart = await page.locator('#chart').boundingBox();
    const x = Math.round(chart.x + chart.width * .3), y = Math.round(chart.y + chart.height * .48);
    const state = () => page.evaluate(() => {
      const d = window.__alfaDebug.drawings;
      return [d.tool, ...d.history.doc.drawings.map(obj => obj.type)];
    });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, i) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x:x+i, y:y+i/3 }] });
    if (phone) await page.touchscreen.tap(x,y);
    else await page.mouse.click(x,y);
    assert.deepEqual(await state(), ['brush']);
    if (phone) {
      await touch('touchStart',0);
      for (let i=5; i<=75; i+=5) await touch('touchMove',i);
      await touch('touchEnd');
    } else {
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x+75,y+25,{steps:15});
      await page.mouse.up();
    }
    assert.deepEqual(await state(), ['brush','brush']);
    await page.screenshot({ path: `${prefix}-brush.png` });
    if (!phone) {
      await page.mouse.click(x,y,{button:'right'});
      assert.deepEqual(await state(), ['cursor','brush']);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Control+z');
      assert.deepEqual(await state(), ['cursor']);
      await page.keyboard.press('Control+Shift+z');
      assert.deepEqual(await state(), ['cursor','brush']);
      if (width === 1440) {
        await page.click('#drawing-tools [data-group="shapes"]');
        await page.click('.tool-flyout [data-tool="brush"]');
        await page.mouse.move(x,y);
        await page.mouse.down();
        // Deterministic stress probe; not a latency benchmark.
        const result = await page.evaluate(({x,y}) => {
          const d = window.__alfaDebug.drawings;
          const first = d.draft.points[0];
          for (let i=1; i<=2100; i++) {
            d.host.dispatchEvent(new PointerEvent('pointermove', {pointerId:1, pointerType:'mouse', buttons:1,
              clientX:x+i/10, clientY:y+30*Math.sin(i/50), bubbles:true}));
          }
          const start = d.draft.points[0];
          return { points:d.draft.points.length, startPreserved:first.price === start.price && first.time === start.time };
        }, {x,y});
        await page.mouse.up();
        console.log('long brush probe', result);
        await writeFile(`${prefix}-long.json`, JSON.stringify(result));
        assert.ok(result.points <= 2000 && result.startPreserved);
        const lastStroke = () => page.evaluate(() => window.__alfaDebug.drawings.history.doc.drawings.at(-1).points);
        const saved = await lastStroke();
        assert.equal(saved.length, result.points);
        await page.keyboard.press('Escape');
        await page.keyboard.press('Control+z');
        assert.deepEqual(await state(), ['cursor','brush']);
        await page.keyboard.press('Control+Shift+z');
        assert.deepEqual(await lastStroke(), saved);
        await page.click('[data-chart-navigation="zoom-in"]:visible');
        assert.deepEqual(await lastStroke(), saved);
        await page.reload({waitUntil:'domcontentloaded'});
        await page.waitForFunction(() => window.__alfaDebug?.drawings?.ready && document.querySelector('#chart-loading')?.hidden);
        assert.deepEqual(await lastStroke(), saved);
      }
    }
    console.log('PASS brush', width);
    await page.close();
  }
} finally { await browser.close(); }
