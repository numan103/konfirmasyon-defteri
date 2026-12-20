import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tierUi = html.slice(html.indexOf('function applyTierUi()'), html.indexOf('function accessErrText('));

test('trading terminal and Alfa Charts default to admin-only page tiers', () => {
  const tiers = html.slice(html.indexOf('const PAGE_TIER = {'), html.indexOf('// Referans linkleri'));
  assert.match(tiers, /trading:\s*'admin'/);
  assert.match(tiers, /alfacharts:\s*'admin'/);
});

test('Alfa Charts left the primary navigation and lives on the Ek page', () => {
  assert.ok(!html.includes('id="tab-alfacharts"'), 'desktop Charts link removed from the navbar');
  assert.ok(!html.includes('id="mnav-alfacharts"'), 'mobile Charts link removed from the menu');
  assert.ok(html.includes("{ icon: '📈', href: '/alfa-charts.html', title: 'Alfa Charts'"), 'Ek page carries the Charts entry');
});

test('Trading Terminal is gone from top navigation and home shortcuts', () => {
  assert.ok(!html.includes('id="tab-trading"'));
  assert.ok(!html.includes('id="mnav-trading"'));
  assert.ok(!html.includes('class="tv-term"'));
  assert.ok(!html.includes('href="?page=trading" data-nav data-admin-only'));
  assert.ok(!html.includes('href="?page=trading" class="home-card"'));
  assert.ok(!tierUi.includes('[data-admin-only]'));
});

test('Trading Terminal and Alfa Charts live in the shared Ek grid', () => {
  const ek = html.slice(html.indexOf('function renderEk()'), html.indexOf('function init()'));
  assert.match(ek, /page: 'trading', title: 'Trading Terminali'/);
  assert.match(ek, /href: '\/alfa-charts\.html', title: 'Alfa Charts'/);
});

test('Trader dropdown label uses the same color as other nav links', () => {
  assert.match(html, /\.nav-drop \.drop-btn \{[^}]*color: var\(--text-2\)/);
});

test('direct page access still goes through siteCanOpen', () => {
  const show = html.slice(html.indexOf('function showPage(name, skipAnim)'), html.indexOf('currentPage = name;'));
  assert.ok(show.includes('if (!siteCanOpen(name))'));
  assert.ok(show.includes("name = 'erisim'"));
});
