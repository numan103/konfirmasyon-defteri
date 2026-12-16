// Synthetic swing extremes; verify drawing gestures against the real chart projection.
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const arg = key => process.argv.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3);
const origin = arg('url') || 'http://127.0.0.1:8788';
const dir = resolve(arg('shots') || '.qa-reports/swings');
await mkdir(dir, {recursive:true});
const {chromium} = await import(pathToFileURL(resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({executablePath:arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try {
  for (const width of [1440,390,1024,844]) {
    const phone = width < 900;
    const height = ({1440:900,390:844,1024:768,844:390})[width];
    const page = await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone});
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => { window.WebSocket = class {close(){} send(){}}; });
    const now = Math.floor(Date.now()/3600000)*3600000;
    const candles = Array.from({length:500}, (_,i) => {
      const t = now - (499-i)*3600000;
      const p = 100 + Math.round(4*Math.cos(i/5));
      return [t,String(p),String(i===455 ? 132 : i===464 ? 115 : p+2),String(i===488 ? 85 : p-2),String(p+1),'100',t+3599999,'0',20,'40','0','0'];
    });
    await page.route('**/api/v3/klines?**', r => r.fulfill({json:candles}));
    await page.route('**/api/eco-cal', r => r.fulfill({json:{ok:true,items:[{title:'Test',impact:'High',date:new Date(now-9*3600000).toISOString()}]}}));
    const ready = () => page.waitForFunction(() => window.__alfaDebug?.drawings?.ready && document.querySelector('#chart-loading')?.hidden);
    const last = () => page.evaluate(() => window.__alfaDebug.drawings.history.doc.drawings.at(-1));
    try {
      await page.goto(`${origin}/alfa-charts.html?debug=1&interval=1h`,{waitUntil:'domcontentloaded'});
      await ready();
      assert.equal(await page.getAttribute('#chart-timezone','data-timezone'),'Europe/Istanbul');
      await page.waitForSelector('.future-time-ticks span');
      const news = page.locator('.chart-news-bubble').first();
      await news.waitFor();
      assert.equal((await news.boundingBox()).width,16);
      await page.screenshot({path:`${dir}/${width}-start.png`});
      if (!phone) {
        assert.ok(await page.locator('#chart-type-button').evaluate(el => {
          const r = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }), 'chart type reachable');
        const thumb = () => page.locator('#right-panel').evaluate(el => getComputedStyle(el).scrollbarColor);
        const initial = await thumb();
        await page.hover('#right-panel');
        assert.notEqual(await thumb(),initial);
        const fav = page.locator('#drawing-rail-favorites button');
        await fav.first().dragTo(fav.nth(1));
        assert.equal(await fav.first().getAttribute('data-tool'),'rectangle');
      }
      const draw = async type => {
        if (phone) {
          await page.tap('#mobile-draw-fab-button');
          await page.tap(`#mobile-all-tools [data-tool="${type}"]:visible`);
          await page.waitForFunction(tool => !document.body.classList.contains('tools-open') && window.__alfaDebug.drawings.tool === tool,type);
          await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished.catch(() => {}))));
        } else await page.click(`#drawing-rail-favorites [data-tool="${type}"]`);
        const points = await page.evaluate(() => {
          const d = window.__alfaDebug.drawings, r = d.host.getBoundingClientRect();
          return [[-36,'high'],[-12,'low']].map(([i,key]) => {
            const b = d.getBars().at(i);
            const point = {time:b.time,price:b[key]};
            const {x,y} = d.project(point);
            return {x:Math.round(r.x+x+2),y:Math.round(r.y+y+2),point};
          });
        });
        const [a,b] = points;
        if (phone) {
          const cdp = await page.context().newCDPSession(page);
          const touch = (type,p) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p.x,y:p.y}]:[]});
          await touch('touchStart',a);
          await touch('touchMove',b);
          await touch('touchEnd');
        } else {
          await page.mouse.move(a.x,a.y);
          await page.mouse.down();
          await page.mouse.move(b.x,b.y,{steps:12});
          await page.mouse.up();
        }
        const drawing = await last();
        assert.equal(drawing?.type,type);
        assert.deepEqual(drawing.points,points.map(p=>p.point));
        return points;
      };
      await draw('rectangle');
      const [a,b] = await draw('fibonacci');
      if (phone) await page.tap('#mobile-draw-actions [data-quick="settings"]');
      else await page.mouse.dblclick((a.x+b.x)/2,(a.y+b.y)/2);
      await page.click('[data-fib-preset="golden"]');
      await page.fill('[aria-label="0.65 seviye açıklaması"]','Bölge');
      await page.check('#fib-right');
      await page.check('#fib-log');
      await page.check('#fib-background');
      await page.selectOption('#fib-format','percent');
      await page.selectOption('#fib-align','right');
      await page.screenshot({path:`${dir}/${width}-fib.png`});
      await page.click('#drawing-settings [type=submit]');
      await page.waitForSelector('.drawing-settings-dialog',{state:'detached'});
      const fib = await last();
      assert.ok(fib.fibLog && fib.fibExtendRight && fib.levels.includes(.65));
      assert.equal(fib.fibNotes['0.65'],'Bölge');
      await page.waitForFunction(() => [...document.querySelectorAll('.drawing-label')].some(t=>t.textContent.includes('65%')));
      await page.screenshot({path:`${dir}/${width}-swing.png`});
      if (!phone) {
        await page.click('.session-boxes-side summary');
        await page.click('#session-boxes-settings');
        const first = page.locator('[data-session-name]').first();
        await first.fill('Tokyo');
        await page.click('[data-labels="hide"]');
        assert.equal(await first.isDisabled(),true);
        await page.locator('[data-session-label]').first().click();
        assert.equal(await first.inputValue(),'Tokyo');
        await page.screenshot({path:`${dir}/${width}-sessions.png`});
        await page.click('#is-apply');
        await page.keyboard.press('Escape');
        await page.click('#chart-timezone');
        await page.selectOption('#timezone-form select','UTC');
        await page.click('#timezone-form .apply');
      }
      await page.reload({waitUntil:'domcontentloaded'});
      await ready();
      assert.equal(await page.getAttribute('#chart-timezone','data-timezone'),phone?'Europe/Istanbul':'UTC');
      if (!phone) {
        assert.equal(await page.locator('#drawing-rail-favorites button').first().getAttribute('data-tool'),'rectangle');
        await page.click('.session-boxes-side summary');
        await page.click('#session-boxes-settings');
        assert.equal(await page.locator('[data-session-name]').first().inputValue(),'Tokyo');
        assert.equal(await page.locator('[data-session-name]').nth(1).isDisabled(),true);
        await page.click('#settings-close');
      }
      await draw('fibonacci');
      assert.equal((await last()).fibFormat,'percent');
      assert.equal((await last()).fibNotes['0.65'],'Bölge');
      assert.deepEqual(errors,[]);
      console.log('PASS',width,'swing anchors, fib preferences, axis and news', phone?'touch':'rail, scroll, sessions, time zone');
    } catch (err) {
      await page.screenshot({path:`${dir}/${width}-failure.png`});
      console.error({width,errors});
      throw err;
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
