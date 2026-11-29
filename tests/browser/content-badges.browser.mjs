import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright'))));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const base = arg('url') || 'http://127.0.0.1:4199';
try {
  const page = await browser.newPage();
  await page.goto(base + '/gizlilik.html', { waitUntil: 'domcontentloaded' });
  await page.setContent('<html lang="tr"><head></head><body><main id="fixture"></main></body></html>');
  await page.addStyleTag({ url: base + '/assets/content-badges.css?v=1' });
  const start = Date.parse('2026-11-30T10:00:00Z');
  await page.evaluate(start => {
    Date.now = () => start;
    const root = document.getElementById('fixture');
    for (const [id, time] of [['fresh', start], ['old', start - 48 * 3600000], ['future', start + 3600000]]) {
      const card = document.createElement('article'); card.id = id;
      card.dataset.contentPublishedAt = new Date(time).toISOString();
      card.style.cssText = 'box-sizing:border-box;max-width:500px;border:1px solid gray;padding:16px;margin:12px;';
      card.appendChild(document.createTextNode('Yayın başlığı'));
      const button = document.createElement('button'); button.textContent = 'Oynat'; card.appendChild(button);
      root.appendChild(card);
    }
  }, start);
  await page.addScriptTag({ url: base + '/assets/content-badges.mjs?v=1', type: 'module' });
  await page.locator('#fresh > .content-new-badge').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#fresh > .content-new-badge').textContent(), 'YENİ');
  assert.equal(await page.locator('#old > .content-new-badge').count(), 0);
  assert.equal(await page.locator('#future > .content-new-badge').count(), 0);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const geometry = await page.locator('#fresh').evaluate(card => {
      const badge = card.querySelector('.content-new-badge'), b = badge.getBoundingClientRect(), c = card.getBoundingClientRect();
      return { left: b.left - c.left, top: b.top - c.top, inside: b.right <= c.right,
        overlapsControls: b.bottom > card.querySelector('button').getBoundingClientRect().top };
    });
    assert.ok(geometry.left >= 0 && geometry.left <= 12 && geometry.top >= 0 && geometry.top <= 10 && geometry.inside,
      'badge stays in top-left at ' + width);
    assert.equal(await page.locator('#fresh > button').isEnabled(), true);
    assert.equal(geometry.overlapsControls, false, 'badge never overlaps text controls at ' + width);
  }
  await page.evaluate(() => { document.documentElement.lang = 'en'; });
  await page.waitForFunction(() => document.querySelector('#fresh .content-new-badge').textContent === 'NEW');
  await page.evaluate(start => {
    Date.now = () => start + 48 * 3600000 - 1;
    window.dispatchEvent(new Event('focus'));
  }, start);
  assert.equal(await page.locator('#fresh > .content-new-badge').isVisible(), true);
  await page.evaluate(start => {
    Date.now = () => start + 48 * 3600000;
    window.dispatchEvent(new Event('focus'));
  }, start);
  assert.equal(await page.locator('#fresh > .content-new-badge').isVisible(), false, 'expires exactly at 48 hours');
  await page.evaluate(start => {
    const card = document.getElementById('fresh');
    card.dataset.contentPublishedAt = new Date(start).toISOString(); // same post re-rendered
  }, start);
  await page.waitForFunction(() => !document.querySelector('#fresh').classList.contains('has-new-content'));
  assert.equal(await page.locator('#fresh > .content-new-badge').isVisible(), false, 're-render does not renew old content');
  await page.evaluate(start => { document.getElementById('fresh').dataset.contentPublishedAt = new Date(start + 48 * 3600000).toISOString(); }, start);
  await page.locator('#fresh > .content-new-badge').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#fresh > .content-new-badge').count(), 1, 'new publication reuses one badge');
  console.log(JSON.stringify({ passed: true, exact48Hours: true, futureHidden: true, oldHidden: true, topLeft: true, noResetOnRerender: true }));
} finally { await browser.close(); }
