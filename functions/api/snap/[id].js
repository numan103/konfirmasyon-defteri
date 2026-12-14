// GET /api/snap/<id> — serve a stored chart screenshot. This URL is what
// social/chat crawlers fetch for the link preview (og:image), so it must be
// public, cacheable and byte-identical to the uploaded photo.
export function validSnapId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9]{12}$/.test(id) ? id : '';
}

export async function onRequestGet(context) {
  const { params, env } = context;
  const id = validSnapId(params.id);
  if (!id) return new Response('Not found', { status: 404 });
  if (!env?.SNAP_KV) return new Response('Unavailable', { status: 503 });
  const entry = await env.SNAP_KV.getWithMetadata('snap:' + id, { type: 'arrayBuffer' });
  if (!entry.value) return new Response('Not found', { status: 404 });
  const ct = entry.metadata?.ct === 'image/png' ? 'image/png' : 'image/jpeg';
  return new Response(entry.value, {
    headers: {
      'Content-Type': ct,
      'Cache-Control': 'public, max-age=86400, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
