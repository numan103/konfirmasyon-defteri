import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const TG = 'https://t.me/alfatraderspublic';

test('main navigation keeps only the core surfaces; Influencer moves to Ek', () => {
  const nav = html.slice(html.indexOf('<nav class="navbar"'), html.indexOf('<div class="nav-contact"'));
  const mobile = html.slice(html.indexOf('<div class="nav-mobile-body">'), html.indexOf('<div class="mnav-contact"'));
  assert.ok(!nav.includes('id="tab-influencer"'), 'Influencer must leave the desktop nav');
  assert.ok(!mobile.includes('id="mnav-influencer"'), 'Influencer must leave the mobile nav');
  for (const id of ['tab-home', 'tab-alfatrading', 'tab-portfoy', 'tab-eduplans']) {
    assert.ok(nav.includes(`id="${id}"`), id + ' stays in the core nav');
  }
});

test('Ek hub lists the secondary surfaces that left the main nav', () => {
  const ek = html.slice(html.indexOf('function renderEk()'), html.indexOf('const INF_CHECK_KEY'));
  for (const page of ['influencer', 'calendar', 'calc', 'data', 'defter', 'indicators', 'designer']) {
    assert.ok(ek.includes(`page: '${page}'`), page + ' card must exist in Ek');
  }
});

test('Alfa Dergi surfaces are removed from the site (owner decision 2026-12-14)', () => {
  for (const gone of ['id="page-news"', 'id="home-mag-reader"', 'id="news-weekly"', 'Alfa Dergi', 'function renderNews(']) {
    assert.ok(!html.includes(gone), 'must stay removed: ' + gone);
  }
  assert.ok(html.includes(TG), 'public Telegram channel link stays for other surfaces');
});

test('landing CTA sits above the hero video so the first action is visible immediately', () => {
  const cta = html.indexOf('id="hero-register"');
  const video = html.indexOf('id="lp-hero-video-frame"');
  assert.ok(cta > -1 && video > cta, 'register CTA must come before the hero video');
});
