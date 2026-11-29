import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const api = fs.readFileSync(new URL('../api/edu-shared.mjs', import.meta.url), 'utf8');
const ctx = {};
vm.runInNewContext(html.slice(html.indexOf('function hmrNorm('), html.indexOf('function hmrSectionContent(')) +
  '\nthis.section = hmrSectionForEntry;', ctx);
test('PEPE charts and altcoin titles never fall into macro by default', () => {
  for (const en of [
    { title: 'PEPE', body: '' },
    { title: 'PEPEUSDT haftalık analiz', body: 'Likidite bölgesi' },
    { title: '$PEPE/USDT', body: 'BTC hareketine rağmen seviye korunuyor' },
    { title: 'Altcoin analizi PEPE', category: 'Haber' },
  ]) assert.equal(ctx.section(en), 'alt', JSON.stringify(en));
});
test('an explicitly selected magazine section wins over keyword heuristics', () => {
  assert.equal(ctx.section({ section: 'alt', title: 'PEPE', body: 'BTC gold fed likidite' }), 'alt');
  assert.equal(ctx.section({ section: 'macro', title: 'PEPE piyasa haberi' }), 'macro');
  assert.equal(ctx.section({ section: 'bad', title: 'Bitcoin' }), 'btc');
});
test('existing categories still route to their expected sections', () => {
  for (const [title, expected] of [['BTC', 'btc'], ['Gold', 'gold'], ['EURUSD', 'forex'], ['Alfa Edu', 'edu'], ['Fed faiz kararı', 'macro']]) {
    assert.equal(ctx.section({ title }), expected);
  }
});
test('section choice survives the public magazine projection', () => {
  assert.match(api, /section:\s*\['macro', 'btc', 'alt', 'gold', 'forex', 'edu'\]\.includes/);
});
test('public reader receives only valid explicit sections from the saved document', async () => {
  const context = {
    SUPABASE_URL: 'https://storage.example.test', SUPABASE_KEY: 'fixture',
    sbHeaders: () => ({}), cleanPDF: () => null, LEGACY_MAGAZINE_MESSAGES: [],
    readMagazineSnapshot: async () => [], groupMagazineArticles: entries => entries,
    fetch: async () => ({ ok: true, json: async () => [{
      updated_at: '2026-11-29T12:00:00Z', data: { authors: [], entries: [
        { id: 'pepe', title: 'PEPE', body: 'BTC gold fed', publishedAt: '2026-11-29T12:00:00Z', sourceKind: 'manual', section: 'alt' },
        { id: 'invalid', title: 'Fed', publishedAt: '2026-11-29T12:00:00Z', sourceKind: 'manual', section: 'invalid' },
      ] },
    }] }),
  };
  vm.runInNewContext(api.slice(api.indexOf('async function alfaNews('), api.indexOf('async function writeEduShared(')) + '\nthis.read = alfaNews;', context);
  let output;
  await context.read({ method: 'GET' }, { status() { return this; }, json(value) { output = value; } });
  assert.equal(output.ok, true);
  assert.equal(output.data.entries.find(e => e.id === 'pepe').section, 'alt');
  assert.equal(output.data.entries.find(e => e.id === 'invalid').section, '');
});
test('home editor loads the full writable document without requiring the news route', () => {
  assert.match(html, /id="home-mag-editor-slot"/);
  assert.match(html, /loadNews\(\{ editor: true \}\)/);
  assert.match(html, /className = 'mag-in e-section-in'/);
});
