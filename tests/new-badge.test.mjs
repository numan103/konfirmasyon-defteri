import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const landing = html.slice(html.indexOf('<div id="landing">'), html.indexOf('<div id="auth-gate"'));
const appNav = html.slice(html.indexOf('<nav class="navbar">'), html.indexOf('<div class="nav-mobile-backdrop"'));
const mobileHead = html.slice(html.indexOf('<div class="nav-mobile-head">'), html.indexOf('<div class="nav-mobile-body">'));
const pano = html.slice(html.indexOf('<div id="page-pano"'), html.indexOf('<div id="page-', html.indexOf('<div id="page-pano"') + 20));

test('YENİ rozeti marka adında değil, yeni özellik girişlerinde gösterilir', () => {
  assert.ok(!landing.includes('new-badge'), 'giriş sayfasında marka yanında rozet olmamalı');
  const navBrand = /<a href="\?page=home" class="nav-brand" id="nav-home"[\s\S]*?<\/a>/.exec(appNav);
  assert.ok(navBrand, 'uygulama markası bulunmalı');
  assert.ok(!navBrand[0].includes('new-badge'), 'uygulama menüsünde marka yanında rozet olmamalı');
  assert.ok(!mobileHead.includes('new-badge'), 'mobil menü başlığında marka yanında rozet olmamalı');
});

test('ikincil araçlar sade menüde tekrarlanmaz; rozetleri sayfalarında korunur', () => {
  for (const id of ['tab-defter', 'tab-review', 'tab-pano', 'mnav-defter', 'mnav-review', 'mnav-pano']) {
    assert.ok(!html.includes('id="' + id + '"'), id + ' ana menüden taşındı');
  }
  for (const feature of ['defter', 'review', 'pano']) {
    assert.ok(html.includes('class="new-badge" data-new-feature="' + feature + '"'), feature + ' sayfa rozeti korunmalı');
  }
});

test('yeni özellik sayfa başlıkları ve ek kartları rozet taşır', () => {
  const defter = html.slice(html.indexOf('<div id="page-defter"'), html.indexOf('<div id="page-defter"') + 700);
  assert.match(defter, /eg-brand-name[^>]*>[^<]*<\/span><i class="new-badge"[^>]*>YENİ<\/i>/, 'Check List başlığında rozet olmalı');
  const review = html.slice(html.indexOf('<div id="page-review"'), html.indexOf('<div id="page-review"') + 700);
  assert.match(review, /eg-brand-name[^>]*>[^<]*<\/span><i class="new-badge"[^>]*>YENİ<\/i>/, 'Haftalık Değerlendirme başlığında rozet olmalı');
  assert.match(pano, /<span class="pano-t">[^<]*<\/span>\s*<i class="new-badge"/, 'pano araç çubuğunda rozet olmalı');
  assert.match(html, /c\.page === 'review' \|\| c\.page === 'pano'/, 'ek kartlarında rozet koşulu olmalı');
});

test('her YENİ rozeti özellik kayıt defterindeki bir kimliğe bağlı', () => {
  const tags = [...html.matchAll(/<i class="new-badge" data-new-feature="([^"]+)"/g)].map(m => m[1]);
  assert.equal(tags.length, 6);
  assert.deepEqual([...new Set(tags)], ['charts-members', 'defter', 'review', 'pano', "' + c.page + '"]);
  assert.ok(html.includes('/assets/site-features.mjs'), '1 haftalık ömür kayıt defteri yüklenmeli');
  const corners = [...html.matchAll(/<span class="new-corner[^"]*" data-new-feature="([^"]+)"/g)].map(m => m[1]);
  // Morning check-in corners live on Alfa Charts now (owner, 2026-12-14).
  assert.deepEqual(corners, ['daily-tasks', 'ayna-sync']);
  assert.ok(html.includes('/assets/site-new.css?v=7') && html.includes('/assets/site-new.mjs?v=6'));
});

test('rozet stili ve çeviri anahtarları tanımlı', () => {
  assert.match(html, /\.new-badge\s*\{/, 'rozet stili tanımlı olmalı');
  assert.match(html, /'ui\.new':\s*\{\s*tr:\s*'YENİ',\s*en:\s*'NEW'\s*\}/);
  assert.match(html, /'ui\.newTitle':/);
  assert.ok(html.includes('prefers-reduced-motion: reduce') && html.includes('animation: none'), 'hareket azaltma desteği olmalı');
});
