import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const asset = name => new URL('../assets/' + name, import.meta.url);

test('günlük notlar genel sayfalardan tamamen kaldırıldı', () => {
  for (const id of [
    'home-daily-notes', 'home-daily-refresh', 'home-daily-status', 'home-daily-feature', 'home-daily-list', 'home-daily-more',
    'edu-daily-notes', 'edu-daily-refresh', 'edu-daily-status', 'edu-daily-reader', 'edu-daily-feature', 'edu-daily-list', 'edu-daily-more'
  ]) {
    assert.equal(html.includes(`id="${id}"`), false, id + ' hâlâ işaretlemede');
  }
  assert.doesNotMatch(html, /Günlük Notlar/, 'Günlük Notlar başlığı kalmamalı');
  assert.doesNotMatch(html, /Günün yazısı · Alfa Edu/, 'günün yazısı tanıtımı kalmamalı');
  assert.doesNotMatch(html, /data-ana-go="daily"/, 'analitik kısayolu kalmamalı');
});

test('günlük not yönetim yüzeyi ve stüdyo modu kaldırıldı', () => {
  for (const id of ['edu-author-modes', 'edu-telegram-inbox', 'edu-telegram-list', 'edu-telegram-status',
    'edu-telegram-refresh', 'edu-telegram-check', 'edu-author-journal', 'edu-daily-add', 'edu-daily-search',
    'edu-daily-publication', 'edu-daily-count']) {
    assert.equal(html.includes(`id="${id}"`), false, id + ' hâlâ işaretlemede');
  }
  assert.doesNotMatch(html, /data-author-mode/, 'günlük/kurs mod sekmeleri kalmamalı');
  assert.doesNotMatch(html, /chOpenDailyNote|chLoadTelegramInbox|chSetStudioMode|chSaveDailyNote|chOpenDailyReader|chOpenDailyViewer/);
  assert.doesNotMatch(html, /DailyNoteSocial/);
  assert.doesNotMatch(html, /chJournalSetup|chQuickJournal|chEnsureJournal|journalSetup/, 'günlük not yazım yolu kalmamalı');
});

test('içerik stüdyosu tek çalışma alanı olarak kurs yöneticisini açık tutar', () => {
  assert.ok(html.includes('id="edu-course-manager"'));
  assert.doesNotMatch(html, /id="edu-course-manager" class="hidden"/);
  for (const id of ['edu-author-preview', 'edu-author-student', 'edu-author-reload', 'edu-author-drafts', 'edu-author-tree', 'edu-author-editor-slot']) {
    assert.ok(html.includes(`id="${id}"`), id + ' eksik');
  }
  assert.match(html, /function renderEduStudioTree\(\)/);
  assert.match(html, /async function chSaveForm\(\)/);
});

test('günlük görevler ve defter günlük planı korunur', () => {
  assert.ok(html.includes('id="daily-tasks-panel"'), 'günlük görevler kaldırılmamalı');
  assert.ok(html.includes('/assets/daily-tasks.mjs'), 'günlük görev modülü bağlı kalmalı');
  assert.ok(html.includes('id="daily-note"'), 'defter günlük planı kaldırılmamalı');
  assert.match(html, /const DAILY_PREFIX = 'defter-daily:'/, 'defter günlük planı anahtarı korunmalı');
});

test('günlük nota ait istemci varlıkları ne bağlı ne de dosya olarak duruyor', () => {
  assert.equal(html.includes('daily-note-social'), false);
  assert.equal(html.includes('daily-notes-cover.svg'), false);
  for (const name of ['daily-note-social.mjs', 'daily-note-social.css', 'daily-notes-cover.svg']) {
    assert.equal(fs.existsSync(asset(name)), false, name + ' silinmeli');
  }
});
