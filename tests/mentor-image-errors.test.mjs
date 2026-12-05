import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { sealTrade } from '../lib/mentorship-trades.mjs';

test('image failures expose a safe actionable code, not a generic feed 503 or Telegram secrets', async t => {
  const old = { ...process.env };
  Object.assign(process.env, { SUPABASE_SERVICE_ROLE: 'synthetic-key', TG_BOT_TOKEN: 'synthetic-token', SITE_ADMIN_EMAILS: 'admin@example.test' });
  t.after(() => {
    for (const key of ['SUPABASE_SERVICE_ROLE', 'TG_BOT_TOKEN', 'SITE_ADMIN_EMAILS']) {
      if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key];
    }
  });
  const id = 'mentortrade_' + 'a'.repeat(64);
  const encrypted = sealTrade(id, { photoId: 'synthetic-photo', originalPhotoId: 'synthetic-before' });
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = new URL(url);
    if (u.pathname === '/auth/v1/user') return Response.json({ id: 'synthetic-admin', email: 'admin@example.test' });
    if (u.pathname === '/rest/v1/edu_shared') return Response.json([{ id, data: encrypted }]);
    if (u.hostname === 'api.telegram.org') return Response.json({ ok: false, error_code: 400, description: 'Bad Request: wrong file_id or the file is temporarily unavailable' }, { status: 400 });
    throw Error('unexpected network');
  });
  let status, body;
  const res = { setHeader() {}, status(n) { status = n; return this; }, json(data) { body = data; return this; } };
  await handler({ method: 'GET', headers: { authorization: 'Bearer synthetic-session' }, query: { image: id } }, res);
  assert.equal(status, 502);
  assert.equal(body.error, 'telegram_file_unavailable');
  assert.equal(body.stage, 'telegram_file');
  assert.equal(body.upstreamStatus, 400);
  assert.doesNotMatch(JSON.stringify(body), /synthetic-token|synthetic-photo|wrong file_id/);
});

for (const scenario of ['nested-path', 'large-photo', 'telegram-redirect', 'bad-path', 'external-redirect', 'too-large', 'bad-magic']) {
  test('Telegram photo proxy accepts valid bounded media: ' + scenario, async t => {
    const old = { ...process.env };
    Object.assign(process.env, { SUPABASE_SERVICE_ROLE: 'synthetic-key', TG_BOT_TOKEN: 'synthetic-token', SITE_ADMIN_EMAILS: 'admin@example.test' });
    t.after(() => {
      for (const key of ['SUPABASE_SERVICE_ROLE', 'TG_BOT_TOKEN', 'SITE_ADMIN_EMAILS']) {
        if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key];
      }
    });
    const id = 'mentortrade_' + 'b'.repeat(64);
    const data = sealTrade(id, { photoId: 'synthetic-photo' });
    const bytes = new Uint8Array([255, 216, 255, 224, 1, 2]);
    let downloads = 0;
    t.mock.method(globalThis, 'fetch', async url => {
      const u = new URL(url);
      if (u.pathname === '/auth/v1/user') return Response.json({ id: 'synthetic-admin', email: 'admin@example.test' });
      if (u.pathname === '/rest/v1/edu_shared') return Response.json([{ id, data }]);
      if (u.pathname.endsWith('/getFile')) return Response.json({ ok: true, result: {
        file_path: scenario === 'bad-path' ? '../private.jpg' : scenario === 'nested-path' ? 'photos/2026/file_1.jpg' : 'photos/file_1.jpg',
        file_size: scenario === 'too-large' ? 10000001 : scenario === 'large-photo' ? 2500000 : bytes.length
      } });
      assert.equal(u.hostname, 'api.telegram.org');
      assert.ok(u.pathname.startsWith('/file/'));
      downloads++;
      if (scenario === 'telegram-redirect' && downloads === 1) return new Response(null, { status: 302,
        headers: { Location: 'https://api.telegram.org/file/botsynthetic-token/photos/redirected.jpg' } });
      if (scenario === 'external-redirect') return new Response(null, { status: 302,
        headers: { Location: 'https://untrusted.example/steal' } });
      if (scenario === 'bad-magic') return new Response('not an image');
      return new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } });
    });
    let status, body;
    const res = { setHeader() {}, status(n) { status = n; return this; },
      json(value) { body = value; return this; }, end(value) { body = value; return this; } };
    await handler({ method: 'GET', headers: { authorization: 'Bearer synthetic-session' }, query: { image: id } }, res);
    if (['bad-path', 'external-redirect', 'too-large', 'bad-magic'].includes(scenario)) {
      assert.equal(status, 502);
      assert.equal(downloads, ['bad-path', 'too-large'].includes(scenario) ? 0 : 1);
      return;
    }
    assert.equal(status, 200, JSON.stringify(body));
    assert.deepEqual([...body], [...bytes]);
    assert.equal(downloads, scenario === 'telegram-redirect' ? 2 : 1);
  });
}
