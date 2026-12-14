import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as registry from '../assets/site-features.mjs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../assets/site-new.css', import.meta.url), 'utf8');
const js = fs.readFileSync(new URL('../assets/site-new.mjs', import.meta.url), 'utf8');
const landing = html.slice(html.indexOf('<div id="landing">'), html.indexOf('<div id="auth-gate"'));
const appNav = html.slice(html.indexOf('<nav class="navbar">'), html.indexOf('<div class="nav-mobile-backdrop"'));
// İki günlük pencere gerçek takvimle ilerlediği için panel testleri sabit bir referans günü kullanır.
const REFERENCE_NOW = new Date('2026-11-21T12:34:00Z');
const REFERENCE_ACTIVE_IDS = registry.activeIds(REFERENCE_NOW);

function decodeHtml(value) {
  return String(value)
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function makeEl(id = '') {
  const classes = new Set(['hidden']);
  const handlers = {};
  return {
    id, classes, handlers, attrs: {}, textContent: '', focused: false,
    classList: {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle: (c, force) => force ? classes.add(c) : classes.delete(c),
    },
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
    fire(type, event = {}) { for (const fn of handlers[type] || []) fn(event); },
    setAttribute(key, value) { this.attrs[key] = value; },
    getAttribute(key) { return this.attrs[key] ?? null; },
    get hidden() { return classes.has('__hidden__'); },
    set hidden(v) { v ? classes.add('__hidden__') : classes.delete('__hidden__'); },
    focus() { this.focused = true; },
    closest(sel) { return this._closest === sel ? this : null; },
    querySelector(sel) { return this._query?.[sel] || null; },
    querySelectorAll(sel) { return this._queryAll?.[sel] || []; },
  };
}

function load(options = {}) {
  const {
    seen = null, activeIds = REFERENCE_ACTIVE_IDS, features = registry.FEATURES,
    badges = [], page = 'home', fetchCalls = [], token = 'unit-token',
    syncIds = features.map(f => f.id),
  } = options;
  const store = {};
  if (seen !== null) store['alfa-whats-new-seen-v2'] = JSON.stringify(seen);
  if (syncIds !== null) store['alfa-features-sync-v2'] = JSON.stringify(syncIds);
  const panel = makeEl('whats-new-panel');
  const close = makeEl('wn-close');
  const openCheckin = makeEl('wn-open-checkin');
  const list = makeEl('wn-list');
  const sub = makeEl('wn-sub');
  const counts = [makeEl('count-1'), makeEl('count-2')];
  const buttons = [makeEl('whats-new-btn'), makeEl('whats-new-btn-app')];
  buttons.forEach((b, i) => { b._query = { '.wn-count': counts[i] }; });
  const docHandlers = {};
  const els = {
    'whats-new-panel': panel, 'wn-close': close, 'wn-open-checkin': openCheckin,
    'wn-list': list, 'wn-sub': sub,
  };
  const sf = {
    ...registry,
    FEATURES: features,
    activeIds: () => activeIds,
    activeFeatures: () => features.filter(f => activeIds.includes(f.id)),
    isNew: feature => !!feature && activeIds.includes(feature.id),
    isNewId: id => activeIds.includes(id),
  };
  const mockFetch = async (url, opts) => { fetchCalls.push({ url, opts }); return { ok: true }; };
  const sandbox = {
    localStorage: {
      getItem: k => store[k] ?? null,
      setItem: (k, v) => { store[k] = String(v); },
    },
    document: {
      getElementById: id => els[id] || null,
      querySelectorAll: sel => sel === '.site-new-chip' ? buttons : (sel === '[data-new-feature]' ? badges : []),
      body: { dataset: { page } },
      addEventListener(type, fn) { (docHandlers[type] ||= []).push(fn); },
    },
    window: {
      location: { href: '' },
      ALFA_SITE_FEATURES: sf,
      AlfaMorningCheckin: { maybeShow() { this.opened = true; } },
      siteAccessToken: async () => token,
      siteFetch: (url, opts) => mockFetch(url, opts),
    },
    fetch: mockFetch,
    MutationObserver: class { observe() {} },
    console,
  };
  vm.runInNewContext(js, sandbox);
  return {
    panel, buttons, counts, close, openCheckin, list, sub, badges,
    docHandlers, store, fetchCalls,
    api: sandbox.window.AlfaWhatsNew,
    win: sandbox.window, doc: sandbox.document,
  };
}

test('üst rozet kayıt defterinden beslenir, sabit içerik değildir', () => {
  assert.ok(landing.includes('id="whats-new-btn"'));
  assert.ok(appNav.includes('id="whats-new-btn-app"'));
  assert.ok(!/class="new-badge"/.test(landing));
   assert.ok(html.includes('/assets/site-features.mjs?v=6'));
   assert.ok(html.includes('/assets/site-new.mjs?v=6'));
  assert.ok(html.includes('id="wn-list"') && html.includes('id="wn-sub"'));
  assert.ok(!html.includes('Sabah Kartı</b>'), 'panel sabit satır içermemeli');
  assert.ok(html.includes('<span class="wn-count"></span>'));
  assert.ok(css.includes('.new-badge[hidden]') && css.includes('.site-new-chip[hidden]') && css.includes('#whats-new-btn-app { font-size: 0'));
  assert.ok(css.includes('z-index: 700'));
  assert.ok(css.includes('.new-corner[hidden]') && css.includes('#page-ayna > .new-corner'));
  assert.ok(css.includes('background: linear-gradient(135deg, #7c5cff, #22d3ee)'), 'çip parlak gradient olmalı');
  assert.ok(css.includes('color: #fff; font-size: 11px; font-weight: 800'), 'çip yazısı beyaz ve net olmalı');
  assert.ok(css.includes('background: rgba(0, 0, 0, .26)') && css.includes('color: #fff; font-size: 10px'), 'sayaç net görünmeli');
  assert.ok(!css.includes('#ffb14e') && !css.includes('255, 177, 78') && !css.includes('#7b78f5'), 'eski turuncu/koyu ton kalmamalı');
});

test('aktif özellikler panelde listelenir, rozet sayısı gösterilir', () => {
  const app = load();
  const expected = registry.activeFeatures(REFERENCE_NOW);
  assert.deepEqual(REFERENCE_ACTIVE_IDS, [
    'morning-checkin', 'checkin-config', 'ayna-sync', 'portfoy-clone', 'daily-tasks',
  ]);
  assert.equal(app.panel.classes.has('hidden'), true);
  assert.equal(app.list.innerHTML.length > 0, true);
  for (const feature of expected) {
    assert.ok(decodeHtml(app.list.innerHTML).includes(feature.label), feature.label);
  }
  assert.doesNotMatch(app.list.innerHTML, /Check List/);
  assert.equal(app.counts[0].textContent, String(expected.length));
  assert.equal(app.buttons[0].hidden, false);
  assert.equal(app.buttons[0].classes.has('seen'), false);
   assert.match(app.sub.textContent, /Son 2 gündeki yenilikler/);
});

test('süresi dolan rozetler gizlenir, yeni özellik rozeti kalır', () => {
  const expired = makeEl('old');
  expired.attrs['data-new-feature'] = 'defter';
  expired._closest = 'a';
  const fresh = makeEl('new');
  fresh.attrs['data-new-feature'] = 'morning-checkin';
  fresh._closest = 'a';
  const unknown = makeEl('unknown');
  unknown.attrs['data-new-feature'] = 'bilinmeyen';
  unknown._closest = 'a';

  load({ badges: [expired, fresh, unknown], activeIds: REFERENCE_ACTIVE_IDS });
  assert.equal(expired.hidden, true);
  assert.equal(fresh.hidden, false);
  assert.equal(unknown.hidden, true);
  assert.equal(expired.classes.has('expired'), true);
  assert.equal(fresh.classes.has('expired'), false);
});

test('aktif özellik yoksa üst rozet tamamen kapanır', () => {
  const app = load({ activeIds: [], features: registry.FEATURES });
  assert.ok(app.buttons.every(b => b.hidden), 'chip gizlenmeli');
  assert.equal(app.list.innerHTML, '');
  assert.match(app.sub.textContent, /yeni özellik yok/);
  app.api.open();
  assert.equal(app.panel.classes.has('hidden'), true);
});

test('panel açılınca okundu işaretlenir, yeni özellik eklenince tekrar yanar', () => {
  const app = load();
  app.buttons[0].fire('click', { stopPropagation() {} });
  assert.equal(app.panel.classes.has('hidden'), false);
  assert.equal(app.buttons[0].attrs['aria-expanded'], 'true');
  assert.ok(app.buttons.every(b => b.classes.has('seen')));
  assert.deepEqual(JSON.parse(app.store['alfa-whats-new-seen-v2']), REFERENCE_ACTIVE_IDS);

  const reopened = load({ seen: REFERENCE_ACTIVE_IDS });
  assert.ok(reopened.buttons.every(b => b.classes.has('seen')));
  const newer = load({ seen: ['defter'] });
  assert.ok(newer.buttons.every(b => !b.classes.has('seen')));
});

test('Escape / dış tıklama kapatır, Sabah Kartı aksiyonu doğru yere götürür', () => {
  const app = load();
  app.buttons[0].fire('click', { stopPropagation() {} });
  app.close.fire('click');
  assert.equal(app.panel.classes.has('hidden'), true);
  app.api.open();
  for (const fn of app.docHandlers.keydown || []) fn({ key: 'Escape' });
  assert.equal(app.panel.classes.has('hidden'), true);
  assert.equal(app.buttons[0].focused, true);

  // The morning card lives only on Alfa Charts now — the action always goes there.
  app.api.open();
  app.openCheckin.fire('click');
  assert.equal(app.win.location.href, '/alfa-charts.html');

  const away = load({ page: 'defter' });
  away.api.open();
  away.openCheckin.fire('click');
  assert.equal(away.win.location.href, '/alfa-charts.html');
});

test('yeni özellik listesi değişince oturumla sunucuya tek bildirim gider', async () => {
  const calls = [];
  load({ fetchCalls: calls, syncIds: null });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/edu-shared?kind=site-features');
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers.Authorization, 'Bearer unit-token');

  const cached = load({ fetchCalls: [] });
  assert.deepEqual(cached.fetchCalls, [], 'aynı liste tekrar gönderilmez');
});

test('oturum yoksa özellik bildirimi isteği atılmaz', async () => {
  const calls = [];
  load({ fetchCalls: calls, syncIds: null, token: '' });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls, []);
});

test('tüm rozet ve köşe etiketleri kayıt defterindeki bir kimliğe bağlı', () => {
  const tags = [...html.matchAll(/data-new-feature="([^"]+)"/g)].map(m => m[1]);
  assert.equal(tags.length, 8, 'morning check-in corners moved to Alfa Charts with the card');
  for (const id of tags) {
    const clean = id.includes('c.page') ? 'review' : id;
    assert.ok(registry.findFeature(clean), 'kimlik kayıtlı olmalı: ' + id);
  }
  const corners = [...html.matchAll(/<span class="new-corner[^"]*" data-new-feature="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(corners, ['daily-tasks', 'ayna-sync']);
  const dynamic = /data-new-feature="' \+ c\.page \+ '"/.test(html);
  assert.ok(dynamic, 'ek kartları dinamik kimlik taşımalı');
});
