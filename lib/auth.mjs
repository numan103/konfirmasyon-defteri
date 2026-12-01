// Ortak kimlik / erisim yardimcilari.
//
// requestUser(req)  -> { id, email, jwt, admin } | null
// requestTier(user)  -> 'admin' | 'ref' | 'free' | null

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://fssrtlpjqbavzomynwmg.supabase.co';
const PUB = 'sb_publishable_Zo8BS0jA6f0RBY0DIRUmvg_WsXngIx-';

const FALLBACK_ADMINS = ['ahmetnuman20@gmail.com', 'fjortrades@gmail.com', 'fjortrading@gmail.com'];

export function adminEmails() {
  const configured = [process.env.SITE_ADMIN_EMAILS, process.env.SITE_ADMIN_EMAIL, process.env.SITE_ADMIN_EMAILS_EXTRA]
    .filter(Boolean).join(',');
  if (configured && configured.includes('@')) {
    return [...new Set(configured.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))];
  }
  return [...FALLBACK_ADMINS];
}

export function isAdminEmail(email) {
  const mail = String(email || '').toLowerCase();
  return !!mail && adminEmails().indexOf(mail) >= 0;
}

export function isOwnerEmail(email) {
  return String(email || '').trim().toLowerCase() === 'ahmetnuman20@gmail.com';
}

export function bearer(req) {
  const raw = (req && req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  return String(raw).replace(/^Bearer\s+/i, '').trim();
}

export async function requestUser(req) {
  const jwt = bearer(req);
  if (!jwt) return null;
  try {
    const r = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: PUB, Authorization: 'Bearer ' + jwt }
    });
    if (!r.ok) return null;
    const u = await r.json();
    if (!u || !u.id) return null;
    const meta = u.user_metadata || {};
    return {
      id: u.id,
      email: String(u.email || ''),
      name: String(meta.name || meta.full_name || '').slice(0, 80),
      jwt,
      admin: isAdminEmail(u.email),
    };
  } catch (e) {
    return null;
  }
}

export async function requestTier(user) {
  if (!user) return null;
  if (user.admin) return 'admin';
  if (process.env.SITE_ACCESS_OPEN === '1') return 'ref';
  try {
    const r = await fetch(
      SUPABASE_URL + '/rest/v1/site_access?user_id=eq.' + encodeURIComponent(user.id) + '&select=status',
      { headers: { apikey: PUB, Authorization: 'Bearer ' + user.jwt } }
    );
    if (r.status === 404) return 'ref';
    if (!r.ok) return 'free';
    const rows = await r.json();
    const st = rows && rows[0] && rows[0].status;
    return st === 'verified' ? 'ref' : 'free';
  } catch (e) {
    return 'free';
  }
}

const buckets = new Map();
export function throttle(key, ms) {
  const now = Date.now();
  const last = buckets.get(key) || 0;
  if (now - last < ms) return false;
  buckets.set(key, now);
  if (buckets.size > 5000) {
    for (const [k, t] of buckets) if (now - t > ms * 4) buckets.delete(k);
  }
  return true;
}
