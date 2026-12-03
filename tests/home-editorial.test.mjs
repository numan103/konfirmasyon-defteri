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
});

test('new cover and journal illustration are local assets; reader filters never overwrite raw editor history', () => {
  for (const asset of ['alfa-dergi-cover.svg', 'daily-notes-cover.svg']) {
    const svg = fs.readFileSync(new URL('../assets/' + asset, import.meta.url), 'utf8');
    assert.match(svg, /^<svg/);
    assert.ok(html.includes('/assets/' + asset + '?v=1'));
  }
  assert.ok(html.includes('if (!rawAdmin) magApplyWeek(magData)'));
  assert.ok(html.includes('magMainList().forEach(en =>'));
  assert.ok(api.includes('Number(e.sourceThread) === 977'));
  assert.ok(api.includes("e.type !== 'update'"));
});

test('magazine reading uses full column images and natural document height, not fixed thumbnails', () => {
  const css=fs.readFileSync(new URL('../assets/magazine-layout.css',import.meta.url),'utf8');
  assert.match(html,/\/assets\/magazine-layout\.css\?v=1/);
  assert.match(css,/width:100%; max-width:100%; height:auto; max-height:none; object-fit:contain/);
  assert.match(css,/font-size:20px; line-height:1\.85/);
  assert.match(css,/font-size:18px; line-height:1\.8/);
  assert.match(css,/overflow:visible; container-type:normal/);
  assert.match(css,/\.mag-page\[hidden\] \{ display:none/);
  assert.doesNotMatch(html,/img:not\(:first-of-type\).*max-height:clamp\(24px/);
});
