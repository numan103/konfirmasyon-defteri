import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  MAG_CATEGORIES,
  marketNewsMagazineEntry,
  upsertMagazineEntry,
} from '../lib/magazine-ingest.mjs';

const market = fs.readFileSync(new URL('../lib/market-news.mjs', import.meta.url), 'utf8');

function stubStorage() {
  const state = {
    revision: 'rev-1',
    data: { issueNo: 1, entries: [], authors: [] },
    calls: [],
  };
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE;
  process.env.SUPABASE_SERVICE_ROLE = 'sb_secret_test_only';
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || 'GET';
    state.calls.push({ url: String(url), method, body: init.body });
    if (method === 'GET') {
      return {
        ok: true,
        status: 200,
        json: async () => [{ data: state.data, updated_at: state.revision }],
      };
    }
    const body = JSON.parse(init.body);
    state.data = body.data;
    state.revision = body.updated_at;
    return {
      ok: true,
      status: 200,
      json: async () => [{ id: 1, data: body.data, updated_at: body.updated_at }],
    };
  };
  return {
    state,
    restore() {
      globalThis.fetch = originalFetch;
      if (originalKey == null) delete process.env.SUPABASE_SERVICE_ROLE;
      else process.env.SUPABASE_SERVICE_ROLE = originalKey;
    },
  };
}

const newsItem = {
  title: 'US PPI Slows Sharply to 0.3% as Inflation Cools',
  source: 'CNBC',
  description: 'Producer prices cooled more than expected in October.',
};

test('Alfa News analysis is shaped as a public magazine entry with a stable daily id', () => {
  const input = {
    day: '2026-11-29',
    eventKey: 'data:ppi',
    item: newsItem,
    analysis: 'Etki: POZITIF — BTC ve altın için risk iştahı artıyor.',
    messageId: 1842,
  };
  const entry = marketNewsMagazineEntry(input);
  assert.match(entry.id, /^alfa_news_[a-f0-9]{16}$/);
  assert.equal(
    marketNewsMagazineEntry({ ...input, messageId: 9999 }).id,
    entry.id,
    'different Telegram message ids for the same daily event must not duplicate the article'
  );
  assert.notEqual(
    marketNewsMagazineEntry({ ...input, day: '2026-11-30' }).id,
    entry.id,
    'the same event on another day is a new article'
  );
  assert.equal(entry.sourceKind, 'manual');
  assert.equal(entry.sourceThread, 0);
  assert.equal(entry.sourceMessageId, 0);
  assert.ok(MAG_CATEGORIES.includes(entry.category));
  assert.match(entry.title, /US PPI Slows Sharply/);
  assert.match(entry.body, /US PPI Slows Sharply/);
  assert.match(entry.body, /POZITIF/);
  assert.match(entry.body, /yatırım tavsiyesi değildir/);
  assert.ok(entry.publishedAt && !Number.isNaN(Date.parse(entry.publishedAt)));
  assert.deepEqual(entry.images, []);
});

test('Alfa News magazine write is idempotent and never duplicates the same daily article', async () => {
  const storage = stubStorage();
  try {
    const entry = marketNewsMagazineEntry({
      day: '2026-11-29',
      eventKey: 'data:ppi',
      item: newsItem,
      analysis: 'Etki: POZITIF',
      messageId: 1842,
    });
    const first = await upsertMagazineEntry(entry);
    assert.equal(first.ok, true);
    assert.equal(first.duplicate, false);
    assert.equal(storage.state.data.entries.length, 1);
    assert.equal(storage.state.data.entries[0].id, entry.id);

    const writesAfterFirst = storage.state.calls.filter(c => c.method !== 'GET').length;
    const second = await upsertMagazineEntry(entry);
    assert.equal(second.ok, true);
    assert.equal(second.duplicate, true);
    assert.equal(storage.state.data.entries.length, 1);
    assert.equal(storage.state.calls.filter(c => c.method !== 'GET').length, writesAfterFirst);
  } finally {
    storage.restore();
  }
});

test('Alfa News bot sends never mirror to the magazine, including successful sends', () => {
  assert.doesNotMatch(market, /marketNewsMagazineEntry|upsertMagazineEntry/);
  assert.match(market, /magazineSaved: false/);

  const preview = market.slice(market.indexOf('if (adminPreview)'), market.indexOf('if (dryRun)'));
  const dryRun = market.slice(market.indexOf('if (dryRun)'), market.indexOf('const { chat, thread }'));
  const sent = market.slice(market.indexOf("error: 'telegram_rejected'"), market.indexOf('return res.status(200).json({', market.indexOf("error: 'telegram_rejected'")));
  assert.doesNotMatch(preview, /upsertMagazineEntry/, 'admin preview must not write to the magazine');
  assert.doesNotMatch(dryRun, /upsertMagazineEntry/, 'dry run must not write to the magazine');
  assert.doesNotMatch(sent, /upsertMagazineEntry/, 'successful bot sends must not write magazine data');
});
