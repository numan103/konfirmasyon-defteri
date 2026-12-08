import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('function magPostDate(');
const end = html.indexOf('function magKbIsolate(');
assert.ok(start > 0 && end > start, 'haftalık dergi yardımcıları bulunamadı');
const ctx = { Date, magWeek: () => '16 – 22 Kasım' };
vm.runInNewContext(html.slice(start, end) + '\nthis.magApplyWeek = magApplyWeek; this.magWeekLabelFromDates = magWeekLabelFromDates; this.magIsoWeek = magIsoWeek; this.magWeekKeyOfDate = magWeekKeyOfDate; this.magAssignedWeekKey = magAssignedWeekKey; this.magWeekLabelForKey = magWeekLabelForKey; this.magNormalizeWeekKey = magNormalizeWeekKey; this.magWeekBoundsForKey = magWeekBoundsForKey;', ctx);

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
  assert.equal(data.weekLabel, '16 – 22 Kasım', 'etiket atanmış takvim haftasından gelir');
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

test('atanmış dergi haftası yayın tarihinden bağımsızdır', () => {
  // 1 Aralık Salı günü yayınlanan içerik, açık atama ile 50. haftaya taşınır.
  const week50 = new Date(2026, 11, 8, 12, 0, 0);
  const data = { entries: [entry('assigned', '2026-12-01T10:00:00.000Z', { weekKey: '2026-w50' })] };
  ctx.magApplyWeek(data, week50);
  assert.deepEqual(data.entries.map(e => e.id), ['assigned']);
  assert.equal(data.weekKey, '2026-W50');
  assert.equal(data.issueNo, 50);
  // Aynı içerik 49. haftada görünmez.
  const data49 = { entries: [entry('assigned', '2026-12-01T10:00:00.000Z', { weekKey: '2026-W50' })] };
  ctx.magApplyWeek(data49, new Date(2026, 11, 1, 12, 0, 0));
  assert.deepEqual(data49.entries, [], 'atanmış hafta dışındaki sayıya sızmaz');
});

test('Pazar günü hazırlanan içerik bir sonraki dergi haftasına atanır', () => {
  // 6 Aralık 2026 Pazar 19:20 TRT - kullanıcı gelecek haftayı pazar günü hazırladı.
  assert.equal(ctx.magAssignedWeekKey(entry('sun', '2026-12-06T16:20:00.000Z')), '2026-W50');
  // Cuma günü yayınlanan 49. hafta içeriği 49. haftada kalır.
  assert.equal(ctx.magAssignedWeekKey(entry('fri', '2026-12-04T14:23:00.000Z')), '2026-W49');
  // Cumartesi günü de bulunduğu haftaya aittir.
  assert.equal(ctx.magAssignedWeekKey(entry('sat', '2026-12-05T10:00:00.000Z')), '2026-W49');
});

test('6 Aralık Pazar girişleri 50. haftada görünür, 4 Aralık 49. hafta içeriği geri gelmez', () => {
  const week50 = new Date(2026, 11, 8, 12, 0, 0);
  const data = { entries: [
    entry('mag_macro', '2026-12-06T16:20:00.000Z'),
    entry('mag_btc', '2026-12-06T16:21:00.000Z'),
    entry('mag_gold', '2026-12-06T16:29:00.000Z'),
    entry('old_btc', '2026-12-04T14:23:00.000Z'),
    entry('old_gold', '2026-12-04T14:17:00.000Z'),
  ] };
  ctx.magApplyWeek(data, week50);
  assert.deepEqual(data.entries.map(e => e.id), ['mag_gold', 'mag_btc', 'mag_macro']);
  assert.equal(data.weekLabel, '7 – 13 Aralık');
});

test('yönetici gelecek dergi haftasını seçebilir ve seçim kayıt anahtarına yazılır', () => {
  assert.match(html, /function magWeekPicker\(/);
  assert.match(html, /className = 'mag-in e-week-year'/);
  assert.match(html, /className = 'mag-in e-week-no'/);
  assert.match(html, /Düzenlenen dergi haftası/);
  assert.match(html, /Güncellemenin dergi haftası/);
  assert.match(html, /function magEditorWeekKey\(\)/);
  assert.match(html, /let magEditWeekKey = '';/);
  const picker = html.slice(html.indexOf('function magWeekPicker('), html.indexOf('function magBuildCover('));
  assert.match(picker, /onChange\(ySel\.value \+ '-W' \+ String\(wSel\.value\)\.padStart\(2, '0'\)\)/);
  // Gruplama kopya ürettiği için atama kayıtlı belgeye id ile yazılmalı.
  const editor = html.slice(html.indexOf('function renderMagEditor('), html.indexOf('// Ana sayfa gömülü dergi'));
  assert.match(editor, /const stored = magData\.entries\.find\(x => x && x\.id === en\.id\) \|\| en;/);
  assert.match(editor, /stored\.weekKey = key;/);
});

test('elle eklenen kart ve güncelleme seçili dergi haftasını korur', () => {
  const add = html.slice(html.indexOf('async function magAddEntry('), html.indexOf('async function magAddUpdate('));
  assert.match(add, /weekKey: magEditorWeekKey\(\)/);
  const upd = html.slice(html.indexOf('async function magAddUpdateTo('), html.indexOf('function magBuildUpdCard('));
  assert.match(upd, /weekKey: parent \? magAssignedWeekKey\(parent\) : magEditorWeekKey\(\)/);
  const central = html.slice(html.indexOf('async function magAddUpdate('), html.indexOf('async function magAddUpdate(') + 900);
  assert.match(central, /weekKey: parent \? magAssignedWeekKey\(parent\) : magEditorWeekKey\(\)/);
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
  assert.equal(data.weekLabel, '7 – 13 Aralık', 'Yeni hafta etiketi atanmış dergi haftasından hesaplanır');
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
  assert.match(sec, /const targetKey = magNormalizeWeekKey\(opts\.weekKey\) \|\| magNormalizeWeekKey\(data && data\.weekKey\)/);
  assert.match(sec, /const updates = \(Array\.isArray\(ov\.updates\) \? ov\.updates : \[\]\)\.filter\(u => u && magAssignedWeekKey\(u\) === targetKey\)/);
  assert.match(sec, /if \(updates\.length\)/);
  assert.doesNotMatch(sec, /filteredUpdates/, 'tanımsız filteredUpdates artığı kalmamalı');
  assert.match(sec, /const sectionWeekKey = magNormalizeWeekKey\(sectionAt\) \|\| magWeekKeyOfDate\(sectionAt\)/);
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
