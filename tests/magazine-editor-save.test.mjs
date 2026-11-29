import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function harness({ error = null, mismatch = false, admin = true } = {}) {
  const status = { dataset: {}, textContent: '' };
  const writes = [], local = [];
  let saved;
  const ctx = {
    JSON, Date, setTimeout, clearTimeout, magDocumentLoaded: true,
    magData: { entries: [{ id: 'article', title: 'Yeni yazı', images: [] }] },
    magIsAdmin: () => admin, magInvalidateHome() {},
    document: { getElementById: () => status },
    store: { async set(...args) { local.push(args); } }, NEWS_KEY: 'legacy',
    window: {},
    AUTH: { user: { id: 'anonymous-admin-fixture' }, client: { from: () => ({
      async upsert(row) { writes.push(row); saved = row; return { error }; },
      select() { return { eq() { return { async maybeSingle() {
        return { data: { data: mismatch ? { entries: [] } : saved.data }, error: null };
      } }; } }; },
    }) } },
  };
  const start = html.includes('function magSaveStatus(') ? html.indexOf('function magSaveStatus(') : html.indexOf('async function saveNews(');
  vm.runInNewContext(html.slice(start, html.indexOf('function magInvalidateHome(')) +
    '\nthis.save = saveNews;', ctx);
  return { ctx, writes, local, status };
}
test('magazine save reports an RLS error instead of claiming success', async () => {
  const h = harness({ error: { message: 'RLS denied' } });
  assert.equal(await h.ctx.save(), false);
  assert.equal(h.status.dataset.state, 'error');
  assert.match(h.status.textContent, /kaydedilemedi/i);
});
test('magazine save verifies read-back before showing saved', async () => {
  const h = harness();
  assert.equal(await h.ctx.save(), true);
  assert.equal(h.status.dataset.state, 'saved');
  assert.equal(h.writes.length, 1);
  assert.ok(h.local.some(([key]) => key.includes('anonymous-admin-fixture')));
});
test('magazine mismatched read-back is not a successful save', async () => {
  const h = harness({ mismatch: true });
  assert.equal(await h.ctx.save(), false);
  assert.equal(h.status.dataset.state, 'error');
});
test('guest must not save or write an admin draft', async () => {
  const h = harness({ admin: false });
  assert.equal(await h.ctx.save(), false);
  assert.equal(h.writes.length, 0);
  assert.equal(h.local.length, 0);
});
test('public fallback is never allowed to overwrite the full admin document', async () => {
  const h = harness();
  h.ctx.magDocumentLoaded = false;
  assert.equal(await h.ctx.save(), false);
  assert.equal(h.writes.length, 0);
  assert.equal(h.status.dataset.state, 'error');
});
test('rendering the editor must not prune archived entries from its writable document', () => {
  const render = html.slice(html.indexOf('function renderNews()'), html.indexOf('function magApply()'));
  assert.doesNotMatch(render, /magData\s*=\s*magApplyWeek\(magData\)/);
});
test('editor has directly discoverable add, save, retry and upload controls', () => {
  assert.match(html, /id="mag-editor-add"/);
  assert.match(html, /id="mag-editor-save"/);
  assert.match(html, /id="mag-save-status"[^>]*role="status"/);
  assert.match(html, /className = 'mag-btn sm e-upload'/);
});
test('uploaded image cannot exceed the public reader data-URI limit', () => {
  const files = html.slice(html.indexOf('function magFilesToEntry('), html.indexOf('function magPasteToEntry('));
  assert.match(files, /magReadImage/);
});
test('removing a Telegram image also removes its stored photo id', () => {
  assert.match(html, /function magRemoveImage\(/);
  const start = html.indexOf('function magRemoveImage(');
  const ctx = { URL, saveNews: () => Promise.resolve(), renderNews() {} };
  vm.runInNewContext(html.slice(start, html.indexOf('async function magFilesToEntry(', start)) + '\nthis.remove = magRemoveImage;', ctx);
  const en = { images: ['/api/tg?magPhoto=photo_one', 'https://example.test/chart.png'], photoIds: ['photo_one'] };
  ctx.remove(en, '/api/tg?magPhoto=photo_one');
  assert.deepEqual(en.photoIds, []);
  assert.deepEqual(en.images, ['https://example.test/chart.png']);
});
