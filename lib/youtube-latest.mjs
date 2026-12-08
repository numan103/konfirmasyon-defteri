// The configured public channel only. No arbitrary upstream URL or API key.
export const CHANNEL_ID = 'UCm37PItmzZ5hH_16D9bPMFw';
const FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + CHANNEL_ID;
const UPLOADS = 'https://www.youtube.com/feeds/videos.xml?playlist_id=UU' + CHANNEL_ID.slice(2);
// Verified against both official feeds. This is a labelled availability
// fallback, never represented as a successful live "latest video" lookup.
const VERIFIED = {
  video: { id: 'qumplVPTFuA', title: 'YENİ BİR DÜŞÜNME METODOLOJİSİ / ALFA PSİKOLOJİ', publishedAt: '2026-11-27T15:21:49.000Z' },
  verifiedAt: '2026-11-29T21:59:56.896Z',
};
function decode(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, entity) => {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    if (Object.hasOwn(named, entity.toLowerCase())) return named[entity.toLowerCase()];
    const n = entity[1]?.toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return Number.isInteger(n) && n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
  });
}
export function parseYoutubeFeed(xml, now = Date.now()) {
  if (typeof xml !== 'string' || xml.length > 512000) return null;
  const tag = (block, name) => block.match(new RegExp('<' + name + '>([^<]*)</' + name + '>'))?.[1]?.trim() || '';
  // RSS akışı süre bilgisi vermez; kısa videoları etiket/başlık ipuçlarıyla ele.
  const isShort = block => /yt:isShort/i.test(block) || /shorts\/[\w-]{11}/i.test(block) || /#shorts?\b/i.test(tag(block, 'title'));
  const videos = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, block]) => {
    const id = tag(block, 'yt:videoId'), channel = tag(block, 'yt:channelId');
    const title = decode(tag(block, 'title')).slice(0, 240), publishedAt = tag(block, 'published');
    const at = Date.parse(publishedAt);
    if (channel !== CHANNEL_ID || !/^[\w-]{11}$/.test(id) || !title || !Number.isFinite(at) || at > now || isShort(block)) return [];
    return [{ id, title, publishedAt: new Date(at).toISOString() }];
  }).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return videos[0] || null;
}
function logYouTubeFeedError(feedUrl, error, status) {
  const ts = new Date().toISOString();
  const msg = status ? `HTTP ${status}` : error.message || 'bilinmeyen hata';
  // Console log - production ortamında daha ayrıntılı logging yapılabilir
  console.log(`[YouTube Feed] ${feedUrl} - ${ts} - ${msg}`);
}
let cached = null, pending = null;
export default async function youtubeLatest(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });
  try {
    if (!cached || cached.expires < Date.now()) {
      if (!pending) pending = (async () => {
        let video = null;
        // Önce resmi kanal akışı; yalnızca başarısız olursa resmi uploads akışına düş.
        for (const feed of [FEED, UPLOADS]) {
          try {
            // Cloudflare Pages Functions yalnızca "follow"/"manual" redirect kabul eder;
            // "error" Node'da çalışsa da üretimde TypeError verir.
            const response = await fetch(feed, { signal: AbortSignal.timeout(5000), redirect: 'follow' });
            if (!response.ok) { logYouTubeFeedError(feed, new Error('http_error'), response.status); continue; }
            const parsed = parseYoutubeFeed(await response.text());
            if (parsed) { video = parsed; break; }
            logYouTubeFeedError(feed, new Error('parse_failed'), response.status);
          } catch (e) {
            logYouTubeFeedError(feed, e, null);
          }
        }
        if (!video) throw new Error('youtube_feed_invalid');
        cached = { video, verifiedAt: new Date().toISOString(), expires: Date.now() + 15 * 60000 };
      })().finally(() => { pending = null; });
      await pending;
    }
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
    // Önbellekteki gerçek en yeni video. Akışların tümü okunamazsa catch bloğu
    // etiketli VERIFIED yedeğini stale:true ile döndürür.
    return res.status(200).json({ video: cached.video, channelId: CHANNEL_ID,
      stale: false, verifiedAt: cached.verifiedAt });
  } catch {
    // Sunucuda genel hata - VERIFIED yedeği döndür, stale flag'iyle birlikte
    return res.status(200).json({ video: VERIFIED.video, channelId: CHANNEL_ID,
      stale: true, verifiedAt: VERIFIED.verifiedAt });
  }
}
