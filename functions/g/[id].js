// GET /g/<id> — public photo page for a shared chart screenshot.
// Crawlers (Telegram, X, WhatsApp…) read the OpenGraph tags and unfurl the
// photo; humans see the image with a button back into ALFA CHARTS.
import { validSnapId } from '../api/snap/[id].js';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanText(value, max = 40) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

export async function onRequestGet(context) {
  const { params, env, request } = context;
  const origin = new URL(request.url).origin;
  const id = validSnapId(params.id);
  let meta = null;
  if (id && env?.SNAP_KV) {
    const entry = await env.SNAP_KV.getWithMetadata('snap:' + id, { type: 'arrayBuffer' });
    if (entry.value) meta = entry.metadata || {};
  }
  const chartsUrl = `${origin}/alfa-charts.html`;
  if (!meta) {
    const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width, initial-scale=1">` +
      `<title>ALFA CHARTS — Görüntü bulunamadı</title></head>` +
      `<body style="margin:0;background:#000;color:#dbe6f7;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100dvh;text-align:center;padding:24px">` +
      `<div><h1 style="font-size:20px;margin:0 0 8px">Bu görüntü artık yok</h1>` +
      `<p style="color:#8b98b0;margin:0 0 20px">Bağlantı süresi dolmuş olabilir.</p>` +
      `<a href="${esc(chartsUrl)}" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#2962ff;color:#fff;text-decoration:none;font-weight:600">ALFA CHARTS'ı aç</a></div></body></html>`;
    return new Response(html, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
  const symbol = cleanText(meta.symbol, 24) || 'Grafik';
  const interval = cleanText(meta.interval, 12);
  const name = cleanText(meta.name, 40);
  const title = `ALFA CHARTS${interval ? ` · ${symbol} ${interval}` : ` · ${symbol}`}`;
  const description = name ? `${symbol}${interval ? ' · ' + interval : ''} — ${name} tarafından paylaşıldı` : `${symbol}${interval ? ' · ' + interval : ''}`;
  const imageUrl = `${origin}/api/snap/${id}`;
  const openUrl = meta.symbol
    ? `${chartsUrl}?symbol=${encodeURIComponent(symbol)}${interval ? `&interval=${encodeURIComponent(interval)}` : ''}`
    : chartsUrl;
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${esc(title)}</title>` +
    `<meta name="description" content="${esc(description)}">` +
    `<meta property="og:type" content="website">` +
    `<meta property="og:site_name" content="ALFA CHARTS">` +
    `<meta property="og:title" content="${esc(title)}">` +
    `<meta property="og:description" content="${esc(description)}">` +
    `<meta property="og:image" content="${esc(imageUrl)}">` +
    `<meta property="og:image:type" content="${esc(meta.ct === 'image/png' ? 'image/png' : 'image/jpeg')}">` +
    `<meta name="twitter:card" content="summary_large_image">` +
    `<meta name="twitter:title" content="${esc(title)}">` +
    `<meta name="twitter:description" content="${esc(description)}">` +
    `<meta name="twitter:image" content="${esc(imageUrl)}">` +
    `</head><body style="margin:0;background:#000;color:#dbe6f7;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100dvh;padding:16px;box-sizing:border-box">` +
    `<figure style="margin:0;max-width:1100px;width:100%;text-align:center">` +
    `<img src="${esc(imageUrl)}" alt="${esc(description)}" style="width:100%;height:auto;border-radius:12px;border:1px solid #26304a">` +
    `<figcaption style="margin-top:14px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center">` +
    `<span style="color:#9db4dd;font-size:14px">${esc(description)}</span>` +
    `<a href="${esc(openUrl)}" style="display:inline-block;padding:9px 16px;border-radius:10px;background:#2962ff;color:#fff;text-decoration:none;font-weight:600;font-size:14px">ALFA CHARTS'ta aç</a>` +
    `</figcaption></figure></body></html>`;
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}
