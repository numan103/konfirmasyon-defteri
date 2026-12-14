import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/snap.js';
import { onRequestGet as getSnap } from '../functions/api/snap/[id].js';
import { onRequestGet as getPage } from '../functions/g/[id].js';

function mockKv() {
  const store = new Map();
  return {
    store,
    async put(key, value, opts = {}) {
      const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new TextEncoder().encode(String(value));
      store.set(key, { value: bytes, metadata: opts.metadata || null });
    },
    async getWithMetadata(key, { type } = {}) {
      const hit = store.get(key);
      if (!hit) return { value: null, metadata: null };
      const value = type === 'arrayBuffer' ? hit.value.buffer.slice(0) : new TextDecoder().decode(hit.value);
      return { value, metadata: hit.metadata };
    },
  };
}

const post = (kv, { type = 'image/jpeg', body = new Uint8Array([137, 80, 78, 71, 1, 2, 3]).buffer, query = 'symbol=BTCUSDT&interval=4h&name=numan' } = {}) =>
  onRequestPost({
    request: new Request(`https://alfa-trader.com/api/snap?${query}`, { method: 'POST', headers: { 'content-type': type }, body }),
    env: { SNAP_KV: kv },
  });

test('snap post stores the photo and returns a /g/<id> link', async () => {
  const kv = mockKv();
  const res = await post(kv);
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.match(data.id, /^[A-Za-z0-9]{12}$/);
  assert.equal(data.url, `https://alfa-trader.com/g/${data.id}`);
  assert.equal(data.image, `https://alfa-trader.com/api/snap/${data.id}`);
  const saved = kv.store.get('snap:' + data.id);
  assert.ok(saved);
  assert.equal(saved.metadata.symbol, 'BTCUSDT');
  assert.equal(saved.metadata.interval, '4h');
  assert.equal(saved.metadata.name, 'numan');
  assert.equal(saved.metadata.ct, 'image/jpeg');
});

test('snap image round-trips bytes with its content type', async () => {
  const kv = mockKv();
  const created = await post(kv, { type: 'image/png' });
  const { id } = await created.json();
  const res = await getSnap({ params: { id }, env: { SNAP_KV: kv } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  const served = new Uint8Array(await res.arrayBuffer());
  assert.deepEqual([...served], [137, 80, 78, 71, 1, 2, 3]);
});

test('snap rejects non-images, oversize bodies and invalid ids', async () => {
  const kv = mockKv();
  assert.equal((await post(kv, { type: 'text/plain' })).status, 400);
  const big = new Uint8Array(3 * 1024 * 1024 + 1);
  assert.equal((await post(kv, { body: big.buffer })).status, 400);
  assert.equal((await post(kv, { body: new ArrayBuffer(0) })).status, 400);
  assert.equal((await getSnap({ params: { id: 'nope' }, env: { SNAP_KV: kv } })).status, 404);
  assert.equal((await getSnap({ params: { id: 'Ab3dEf7Gh9Jk' }, env: { SNAP_KV: kv } })).status, 404);
});

test('snap without KV binding reports unavailable', async () => {
  const res = await onRequestPost({
    request: new Request('https://alfa-trader.com/api/snap', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: new Uint8Array([1, 2]).buffer }),
    env: {},
  });
  assert.equal(res.status, 503);
});

test('/g/<id> page carries og:image pointing at the stored photo', async () => {
  const kv = mockKv();
  const created = await post(kv);
  const { id } = await created.json();
  const res = await getPage({ params: { id }, env: { SNAP_KV: kv }, request: new Request(`https://alfa-trader.com/g/${id}`) });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes(`<meta property="og:image" content="https://alfa-trader.com/api/snap/${id}">`));
  assert.ok(html.includes('summary_large_image'));
  assert.ok(html.includes('BTCUSDT'));
  assert.ok(html.includes('/alfa-charts.html?symbol=BTCUSDT&amp;interval=4h'));
});

test('/g/<id> escapes stored metadata and 404s cleanly when missing', async () => {
  const kv = mockKv();
  const created = await post(kv, { query: 'symbol=' + encodeURIComponent('<script>x</script>') + '&interval=4h' });
  const { id } = await created.json();
  const res = await getPage({ params: { id }, env: { SNAP_KV: kv }, request: new Request(`https://alfa-trader.com/g/${id}`) });
  const html = await res.text();
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  const missing = await getPage({ params: { id: 'Ab3dEf7Gh9Jk' }, env: { SNAP_KV: kv }, request: new Request('https://alfa-trader.com/g/Ab3dEf7Gh9Jk') });
  assert.equal(missing.status, 404);
});
