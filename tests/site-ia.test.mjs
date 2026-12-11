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

test('magazine flipbook is editor-only; readers get weekly cards and a Telegram CTA', () => {
  assert.match(html, /#page-news:not\(\.mag-admin\) \.mag-wrap\s*\{\s*display:\s*none/);
  assert.match(html, /#home-mag-reader:not\(\.mag-admin\) #hmr-book\s*\{\s*display:\s*none/);
  const news = html.slice(html.indexOf('<div id="page-news"'), html.indexOf('<div id="mag-zoom">'));
  assert.ok(news.includes('id="news-telegram-cta"'), 'news page needs the Telegram CTA block');
  assert.ok(news.includes(TG), 'news Telegram CTA must link to the public channel');
  const weekly = html.slice(html.indexOf('function renderNewsWeekly()'), html.indexOf('// Ana sayfa gömülü dergi'));
  assert.ok(weekly.includes(TG), 'weekly card reader action must point to Telegram');
  assert.ok(weekly.includes("Telegram'da oku"), 'weekly reader button label');
});

test('hidden flipbook renders do not inflate magazine analytics', () => {
  const magApply = html.slice(html.indexOf('function magApply()'), html.indexOf('function magGoTo('));
  assert.match(magApply, /mag-admin/, 'news flipbook tracking must require the admin-visible book');
  const hmrApply = html.slice(html.indexOf('function hmrApply()'), html.indexOf('function hmrGoTo('));
  assert.match(hmrApply, /mag-admin/, 'home flipbook tracking must require the admin-visible book');
});

test('landing CTA sits above the hero video so the first action is visible immediately', () => {
  const cta = html.indexOf('id="hero-register"');
  const video = html.indexOf('id="lp-hero-video-frame"');
  assert.ok(cta > -1 && video > cta, 'register CTA must come before the hero video');
});
