import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { previewRequest } from '../assets/admin-preview-policy.mjs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const api = fs.readFileSync(new URL('../api/edu-shared.mjs', import.meta.url), 'utf8');
const policy = fs.readFileSync(new URL('../assets/admin-preview-policy.mjs', import.meta.url), 'utf8');

test('Edu opens the packages directly; the AlfaNews calendar dropdown is gone from both menus', () => {
  assert.match(html, /<a href="\?page=eduplans" class="nav-link" id="tab-eduplans" data-nav/);
  assert.match(html, /<a href="\?page=eduplans" class="mnav-link" data-nav data-mnav="eduplans"/);
  const menus = html.slice(html.indexOf('<nav class="navbar">'), html.indexOf('<div class="nav-contact"'));
  const mobile = html.slice(html.indexOf('<div class="nav-mobile-body">'), html.indexOf('<div class="mnav-contact"'));
  assert.ok(!menus.includes('📰 AlfaNews ▾'));
  assert.ok(!mobile.includes('📰 AlfaNews'));
  assert.ok(!html.includes('id="tab-calendar"'));
  assert.ok(!html.includes('data-mnav="calendar"'));
  for (const id of ['tab-egitim', 'tab-strategies', 'tab-analiz', 'tab-indicators', 'tab-designer']) {
    assert.ok(!html.includes('id="' + id + '"'), id + ' must stay out of the direct Edu link');
  }
});

test('Alfa Dergi is fully removed from the site surface (owner decision 2026-12-14)', () => {
  for (const gone of [
    'id="page-news"',
    'id="home-mag-reader"',
    'id="news-weekly"',
    'id="mag-editor"',
    'id="home-magazine-link"',
    'Alfa Dergi',
    'AlfaNews',
    'function renderNews(',
    'async function loadNews(',
    'async function loadHomeMagazine(',
    'function renderHomeMagazine(',
    'function bindNewsPage(',
    'bindNewsPage();',
    "page: 'news'",
    '/assets/alfa-dergi-cover.svg',
    'haftalık Alfa Dergi',
  ]) {
    assert.ok(!html.includes(gone), 'must stay removed: ' + gone);
  }
  const valid = html.slice(html.indexOf('const VALID_PAGES'), html.indexOf('const VALID_PAGES') + 400);
  assert.ok(!/'news'[,}]/.test(valid), "'news' must not be a valid page");
  assert.equal(fs.existsSync(new URL('../assets/alfa-dergi-cover.svg', import.meta.url)), false, 'dergi cover asset deleted');
});

test('news read endpoint stays a public, read-only projection without personal data (backend dormant)', () => {
  assert.match(api, /kind === 'news'.*res\.status\(200\)/s);
  assert.match(api, /function alfaNews\(req, res\)/);
  assert.match(api, /if \(req\.method !== 'GET'\) return res\.status\(405\)/);
  assert.match(api, /id=eq\.1&select=data,updated_at/);
  assert.match(api, /authors,[\s\S]*entries/);
  assert.match(api, /homeSections/);
  assert.ok(!/SUPABASE_SERVICE_ROLE/.test(api.slice(api.indexOf('async function alfaNews'), api.indexOf('async function writeEduShared'))));
  for (const role of ['landing', 'free', 'premium']) {
    assert.equal(previewRequest('/api/edu-shared?kind=news', 'GET', role, 'https://alfa-trader.com').url, '/api/edu-shared?kind=news');
    assert.equal(previewRequest('/api/edu-shared?kind=news', 'POST', role, 'https://alfa-trader.com').status, 403);
  }
  assert.match(policy, /'landing','podcast','youtube','news'/);
});
