// One Supabase auth client per page. Multiple clients sharing the same storage
// key race each other when the access token expires: one refreshes and rotates
// the refresh token, the others get "refresh_token_not_found" and sign the
// whole shared session out. The site client is published on window; chart-only
// pages use the singleton below.
const URL = 'https://fssrtlpjqbavzomynwmg.supabase.co';
const KEY = 'sb_publishable_Zo8BS0jA6f0RBY0DIRUmvg_WsXngIx-';
const AUTH_KEY = 'sb-fssrtlpjqbavzomynwmg-auth-token';
const LEGACY_AUTH_KEY = 'sb-zvnjslmptwmnuhftgqsr-auth-token';
let client = null;
let pending = null;
let scriptLoad = null;

function migrateLegacyAuth() {
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      const legacy = storage.getItem(LEGACY_AUTH_KEY);
      if (!legacy) continue;
      if (!storage.getItem(AUTH_KEY)) storage.setItem(AUTH_KEY, legacy);
      storage.removeItem(LEGACY_AUTH_KEY);
    } catch {}
  }
}

function loadSupabase() {
  if (window.supabase?.createClient) return Promise.resolve();
  if (scriptLoad) return scriptLoad;
  scriptLoad = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0';
    script.onload = () => { scriptLoad = null; resolve(); };
    script.onerror = () => { scriptLoad = null; reject(new Error('Supabase yüklenemedi')); };
    document.head.append(script);
  });
  return scriptLoad;
}

async function createClient() {
  await loadSupabase();
  migrateLegacyAuth();
  // "Beni hatırla" seçimine göre oturum local veya session storage'da olabilir.
  // Doğru depoyu seçmezsek yenileme sonrası kullanıcı giriş ekranına düşer.
  const storage = window.sessionStorage.getItem(AUTH_KEY) ? window.sessionStorage : window.localStorage;
  const created = window.supabase.createClient(URL, KEY, {
    auth: { storage, storageKey: AUTH_KEY, autoRefreshToken: true, detectSessionInUrl: false }
  });
  window.alfaAuthClient = created;
  return created;
}

export function readSessionUser() {
  migrateLegacyAuth();
  const raw = window.sessionStorage.getItem(AUTH_KEY) || window.localStorage.getItem(AUTH_KEY);
  try { return raw ? JSON.parse(raw)?.user || null : null; } catch { return null; }
}

export function setSharedAuthClient(value) {
  client = value || null;
  if (client) window.alfaAuthClient = client;
}

export function getSharedAuthClient() {
  // index.html kendi istemcisini oluşturup yayınlar; modaller onu kullanır.
  const external = window.alfaAuthClient;
  if (external) {
    if (external !== client) { client = external; pending = null; }
    return Promise.resolve(client);
  }
  if (client) return Promise.resolve(client);
  if (!pending) pending = createClient().then(value => { client = value; pending = null; return value; }, error => { pending = null; throw error; });
  return pending;
}
