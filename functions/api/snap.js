// POST /api/snap — store one chart screenshot (JPEG/PNG bytes) in SNAP_KV and
// return a shareable photo link (/g/<id>) whose OpenGraph preview is the image
// itself, so Telegram/X/etc. unfurl the picture when the link is pasted.
// Query params (optional, sanitized): symbol, interval, name (sharer handle).
const MAX_BYTES = 3 * 1024 * 1024;
const TTL_SECONDS = 90 * 24 * 3600;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function clean(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);
}

function makeId() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return [...bytes].map(b => alphabet[b % alphabet.length]).join('');
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env?.SNAP_KV) return json({ ok: false, error: 'snap-unavailable' }, 503);
  const type = (request.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
  if (type !== 'image/jpeg' && type !== 'image/png') return json({ ok: false, error: 'image-required' }, 400);
  const buf = await request.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_BYTES) return json({ ok: false, error: 'image-size' }, 400);
  const url = new URL(request.url);
  const meta = {
    ct: type,
    symbol: clean(url.searchParams.get('symbol'), 24),
    interval: clean(url.searchParams.get('interval'), 12),
    name: clean(url.searchParams.get('name'), 40),
    ts: Date.now(),
  };
  const id = makeId();
  await env.SNAP_KV.put('snap:' + id, buf, { expirationTtl: TTL_SECONDS, metadata: meta });
  return json({ ok: true, id, url: `${url.origin}/g/${id}`, image: `${url.origin}/api/snap/${id}` }, 201);
}
