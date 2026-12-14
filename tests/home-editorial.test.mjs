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

test('removed magazine cover asset is gone; daily-notes cover stays absent', () => {
  assert.equal(fs.existsSync(new URL('../assets/alfa-dergi-cover.svg', import.meta.url)), false, 'dergi kapak asseti kaldırılmalı');
  assert.ok(!html.includes('/assets/alfa-dergi-cover.svg'));
  assert.ok(!html.includes('/assets/daily-notes-cover.svg'));
  assert.ok(fs.existsSync(new URL('../assets/daily-notes-cover.svg', import.meta.url)) === false);
  assert.ok(api.includes('Number(e.sourceThread) === 977'));
  assert.ok(api.includes("e.type !== 'update'"));
});

test('magazine reader surfaces and rejected reader modules are not present', () => {
  assert.doesNotMatch(html,/href="\/assets\/magazine-(?:layout|fit)\.css/);
  assert.doesNotMatch(html,/src="\/assets\/magazine-fit\.mjs/);
  assert.doesNotMatch(html, /id="home-mag-reader"/);
  assert.doesNotMatch(html, /id="page-news"/);
});
