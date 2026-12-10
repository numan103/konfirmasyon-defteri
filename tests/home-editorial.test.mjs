import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const api = fs.readFileSync(new URL('../api/edu-shared.mjs', import.meta.url), 'utf8');

test('removed home promotions and old channel previews are absent from markup', () => {
  const home = html.slice(html.indexOf('id="page-home"'), html.indexOf('id="page-trading"'));
  for (const text of ['Borsanı başla, tüm avantajları aç', 'Kart yok · Aidat yok', 'Öne çıkan ders: Risk Yönetimi', 'İşlem Kanalı — Son Güncellemeler', 'id="hc2-list"', 'home-sec-premium', 'home-sec-basic', 'home-finder', 'home-quick', 'id="home-find"']) {
    assert.ok(!home.includes(text), text);
  }
  assert.ok(home.includes('id="home-edu-section"'));
  assert.ok(home.includes('id="daily-tasks-panel"'));
  assert.ok(!home.includes('home-daily-notes'), 'günlük notlar ana sayfadan kaldırılmalı');
});

test('new cover and journal illustration are local assets; reader filters never overwrite raw editor history', () => {
  for (const asset of ['alfa-dergi-cover.svg']) {
    const svg = fs.readFileSync(new URL('../assets/' + asset, import.meta.url), 'utf8');
    assert.match(svg, /^<svg/);
    assert.ok(html.includes('/assets/' + asset + '?v=1'));
  }
  assert.ok(!html.includes('/assets/daily-notes-cover.svg'));
  assert.ok(fs.existsSync(new URL('../assets/daily-notes-cover.svg', import.meta.url)) === false);
  assert.ok(html.includes('if (!rawAdmin) magApplyWeek(magData)'));
  assert.ok(html.includes('magMainList().forEach(en =>'));
  assert.ok(api.includes('Number(e.sourceThread) === 977'));
  assert.ok(api.includes("e.type !== 'update'"));
});

test('original book styling is restored and the rejected reader modules are not loaded', () => {
  assert.doesNotMatch(html,/href="\/assets\/magazine-(?:layout|fit)\.css/);
  assert.doesNotMatch(html,/src="\/assets\/magazine-fit\.mjs/);
  assert.match(html,/container-type:size/);
  assert.match(html,/#home-mag-reader \.hmr-sec-item img\s*\{[^}]*max-height:clamp\(180px,\s*60cqh,\s*520px\)/);
  assert.match(html,/let hmrIndex = 0/);
  assert.match(html,/id="mag-update-section"|select\.id = 'mag-update-section'/);
});
