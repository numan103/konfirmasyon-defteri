import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('function magPostDate(');
const end = html.indexOf('function magKbIsolate(');
assert.ok(start > 0 && end > start, 'haftalık dergi yardımcıları bulunamadı');
const ctx = { Date, magWeek: () => '16 – 22 Kasım' };
vm.runInNewContext(html.slice(start, end) + '\nthis.magApplyWeek = magApplyWeek; this.magWeekLabelFromDates = magWeekLabelFromDates; this.magIsoWeek = magIsoWeek;', ctx);

const NOW = new Date(2026, 10, 21, 12, 0, 0);
const entry = (id, publishedAt, extra = {}) => ({ id, title: id, publishedAt, type: '', sourceKind: 'mentorship-magazine', sourceThread: 977, ...extra });

test('haftalık dergi Telegram tarihi olmayan eski seed gönderilerini dışarı atar', () => {
  const data = {
    issueNo: 1,
    weekLabel: '1 Kasım',
    entries: [
      entry('seed-1', ''),
      entry('seed-2', 'bozuk'),
      entry('old', '2026-11-09T10:00:00.000Z'),
      entry('fresh-a', '2026-11-19T15:45:09.000Z'),
      entry('fresh-b', '2026-11-20T15:36:40.000Z'),
    ],
  };
  ctx.magApplyWeek(data, NOW);
  assert.deepEqual(data.entries.map((e) => e.id), ['fresh-b', 'fresh-a']);
  assert.equal(data.weekLabel, '19 – 20 Kasım');
  assert.equal(data.issueNo, ctx.magIsoWeek(new Date(2026, 10, 19)));
});

test('now verilmeden çağrılan haftalık filtre çökmez', () => {
  // Kapak ve bölüm çizimi magApplyWeek'i now olmadan çağırır; boş haftada
  // magIsoWeek(undefined) canlı ana sayfada TypeError üretiyordu.
  const empty = { issueNo: 3, weekLabel: 'Eski sayı', entries: [] };
  assert.doesNotThrow(() => ctx.magApplyWeek(empty));
  assert.equal(empty.entries.length, 0);
  assert.ok(Number.isInteger(empty.issueNo) && empty.issueNo >= 1 && empty.issueNo <= 53);
  assert.match(empty.weekLabel, /–/);

  const stale = { issueNo: 3, weekLabel: 'Eski sayı', entries: [entry('old', '2026-11-02T10:00:00.000Z')] };
  assert.doesNotThrow(() => ctx.magApplyWeek(stale));
  assert.equal(stale.entries.length, 0);
  assert.ok(Number.isInteger(stale.issueNo) && stale.issueNo >= 1 && stale.issueNo <= 53);
});

test('hafta ortası güncellemeleri ana kart listesine girmez ama bağlı yazıyla birlikte korunur', () => {
  const data = {
    entries: [
      entry('old', '2026-11-02T10:00:00.000Z'),
      entry('fresh', '2026-11-20T10:00:00.000Z'),
      entry('upd-keep', '', { type: 'update', relId: 'fresh' }),
      entry('upd-drop', '', { type: 'update', relId: 'old' }),
    ],
  };
  ctx.magApplyWeek(data, NOW);
  assert.deepEqual(data.entries.map((e) => e.id), ['fresh', 'upd-keep']);
  const mainCards = data.entries.filter((e) => e.type !== 'update');
  assert.deepEqual(mainCards.map((e) => e.id), ['fresh'], 'updates are side content, not weekly cards');
  assert.equal(data.entries.find((e) => e.id === 'upd-keep').relId, 'fresh');
});

test('bu hafta gönderi yoksa dergi boş kalır ve eski etiket uydurulmaz', () => {
  const data = { issueNo: 7, weekLabel: '1 Kasım', entries: [entry('old', '2026-11-09T10:00:00.000Z')] };
  ctx.magApplyWeek(data, NOW);
  assert.deepEqual(data.entries, []);
  assert.equal(data.weekLabel, '16 – 22 Kasım');
  assert.equal(data.issueNo, 47);
});

test('hafta etiketi Telegram gönderi tarihlerinden üretilir', () => {
  const d = (y, m, day) => new Date(y, m, day);
  assert.equal(ctx.magWeekLabelFromDates([d(2026, 10, 19)]), '19 Kasım');
  assert.equal(ctx.magWeekLabelFromDates([d(2026, 10, 19), d(2026, 10, 20)]), '19 – 20 Kasım');
  assert.equal(ctx.magWeekLabelFromDates([d(2026, 9, 30), d(2026, 10, 2)]), '30 Ekim – 2 Kasım');
});

test('legacy bot records are hidden without mutating the editor archive or real manual articles', () => {
  const data = {
    entries: [
      entry('alfa_news_data_ppi', '2026-11-20T10:00:00Z', { sourceKind: 'manual', category: 'Makro' }),
      entry('bot-other', '2026-11-20T10:00:00Z', { sourceKind: 'manual', newsEventKey: 'data:ppi' }),
      entry('handwritten', '2026-11-20T10:00:00Z', { sourceKind: 'manual' }),
    ],
  };
  const archive = JSON.parse(JSON.stringify(data));
  ctx.magApplyWeek(data, NOW);
  assert.deepEqual(data.entries.map(e => e.id), ['handwritten']);
  assert.equal(archive.entries.length, 3);
});

test('49. haftadan 50. haftaya geçiş - yalnızca 50. hafta kartları kalır', () => {
  // 2026 ISO: 49. hafta = 30 Kasım – 6 Aralık, 50. hafta = 7–13 Aralık.
  const week50 = new Date(2026, 11, 8, 12, 0, 0); // 8 Aralık 2026 Salı
  const data = {
    issueNo: 49,
    weekLabel: '30 Kasım – 6 Aralık',
    entries: [
      entry('old-49', '2026-12-01T10:00:00.000Z'), // 49. hafta - dışlanmalı
      entry('new-50', '2026-12-08T10:00:00.000Z'), // 50. hafta - dahil
    ],
  };
  ctx.magApplyWeek(data, week50);
  assert.deepEqual(data.entries.map((e) => e.id), ['new-50'], '50. haftaya geçince 49. hafta kayıtları atılır');
  assert.equal(data.weekLabel, '8 Aralık', 'Yeni hafta etiketi gönderi tarihinden hesaplanır');
  assert.equal(data.issueNo, 50, 'Hafta 50 gösterilmeli');
});

test('boş dergi kaydı eski sayı etiketini taşımaz', () => {
  const data = { issueNo: 3, weekLabel: 'Eski sayı', entries: [] };
  ctx.magApplyWeek(data, NOW);
  assert.equal(data.entries.length, 0);
  assert.equal(data.weekLabel, '16 – 22 Kasım');
  assert.equal(data.issueNo, 47);
});

test('bölüm sayfası geçmiş hafta güncellemelerini ve tarihli notları süzer', () => {
  const sec = html.slice(html.indexOf('function hmrBuildSectionPage('), html.indexOf('function renderHomeMagazine('));
  assert.match(sec, /const week = magWeekBounds\(new Date\(\)\)/);
  assert.match(sec, /const updates = \(Array\.isArray\(ov\.updates\) \? ov\.updates : \[\]\)\.filter\(u => u && inWeek\(u\.publishedAt\)\)/);
  assert.match(sec, /if \(updates\.length\)/);
  assert.doesNotMatch(sec, /filteredUpdates/, 'tanımsız filteredUpdates artığı kalmamalı');
});

test('hem tam dergi hem ana sayfa gömülü dergi haftalık filtreyi uygular', () => {
  const full = html.slice(html.indexOf('async function loadNews('), html.indexOf('function magAuthor('));
  const home = html.slice(html.indexOf('async function loadHomeMagazine()'), html.indexOf('function invalidateHomeMagazine()'));
  assert.match(full, /magApplyWeek\(magData\)/);
  assert.match(home, /homeMagData = magApplyWeek\(j\.data\)/);
  assert.ok(html.includes('/assets/alfa-dergi-cover.svg?v=1'));
  assert.ok(html.includes('/assets/daily-notes-cover.svg?v=1'));
});

test('forum sohbeti ve teknik başlık yanıtları içindekilere karışmaz', () => {
  const data = { entries: [
    entry('channel', '2026-11-20T10:00:00Z', { sourceThread: undefined, sourceMessageId: 987 }),
    entry('chat', '2026-11-20T11:00:00Z', { sourceKind: 'telegram-chat', sourceThread: 6, sourceMessageId: 965 }),
    entry('topic', '2026-11-20T12:00:00Z', { sourceThread: undefined, sourceKind: 'tech-topic' }),
  ] };
  ctx.magApplyWeek(data, NOW);
  assert.deepEqual(data.entries.map(e => e.id), ['channel']);
});
