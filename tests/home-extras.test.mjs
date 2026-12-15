import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('ayna ve uyap üst menüden kaldırılıp Ek kartlarına taşınır', () => {
  assert.ok(!html.includes('id="tab-ayna"'), 'ayna üst menüde kalmamalı');
  assert.ok(!html.includes('id="tab-uyap"'), 'uyap üst menüde kalmamalı');
  assert.ok(!html.includes('id="mnav-ayna"'), 'ayna mobil menüde kalmamalı');
  assert.ok(!html.includes('id="mnav-uyap"'), 'uyap mobil menüde kalmamalı');
  assert.match(html, /\{\s*icon: '📓', page: 'ayna'/);
  assert.match(html, /\{\s*icon: '🏠', page: 'uyap'/);
});

test('Ek menü sonda kalır, Alfa Influencer üst menüden Ek kartına taşınır', () => {
  const nav = html.slice(html.indexOf('<nav class="navbar"'), html.indexOf('</nav>', html.indexOf('<nav class="navbar"')));
  const mnavStart = html.indexOf('data-mnav="home"');
  const mnav = html.slice(mnavStart, html.indexOf('data-mnav="ek"', mnavStart));
  const navLinks = [...nav.matchAll(/class="nav-link[^"]*"[^>]*id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(navLinks.at(-1), 'tab-ek');
  assert.ok(!navLinks.includes('tab-influencer'), 'influencer üst menüde kalmamalı');
  assert.ok(navLinks.indexOf('tab-ek') > navLinks.indexOf('tab-analitik'));
  assert.ok(!nav.includes('tab-ayna') && !nav.includes('tab-uyap') && !nav.includes('tab-influencer'));
  assert.ok(mnav.includes('data-mnav="analitik"'));
  assert.ok(!mnav.includes('data-mnav="ayna"') && !mnav.includes('data-mnav="uyap"'));
  const mobileTail = html.slice(html.indexOf('data-mnav="ek"', mnavStart), html.indexOf('<div class="mnav-contact">', mnavStart));
  assert.ok(!mobileTail.includes('data-mnav="influencer"'), 'influencer mobil menüde kalmamalı');
  assert.match(html, /\{\s*icon: '📣', page: 'influencer'/);
});

test('ana sayfa odak ve rehber kontrolleri mevcuttur (dergi kaldırıldı)', () => {
  for (const id of ['home-focus', 'hf-date', 'hf-sub', 'hf-news', 'hf-cta', 'home-guide', 'hg-tour', 'hg-count', 'hg-fill', 'hg-steps', 'home-top']) {
    assert.ok(html.includes(`id="${id}"`), `${id} eksik`);
  }
  assert.ok(!html.includes('id="hf-note"'), 'günlük not kısayolu kaldırılmalı');
  assert.ok(!html.includes('body[data-page="home"] #home-guide'), 'başlangıç rehberi ana sayfada görünür olmalı');
  assert.ok(!html.includes('id="hmr-collapse"'), 'dergi kontrolleri kaldırılmalı');
  for (const key of ['home.focus.sub', 'home.guide.title', 'home.guide.tour', 'home.guide.trade', 'home.guide.charts']) {
    assert.ok(html.includes(`'${key}':`), `${key} çevirisi eksik`);
  }
  assert.match(html, /function homeFocusRender\(\)/);
  assert.match(html, /function initHomeExtras\(\)/);
  assert.match(html, /if \(it\.auth\) \{ if \(typeof openAuth === 'function'\) openAuth\('login'\); return; \}/);
});
