const configUrl = '/api/access?op=chart-alarm-config';
const deviceKey = 'alfa-alarm-device:v1';
const configFields = ['symbol', 'cond', 'price', 'basePrice', 'pct', 'repeat', 'name', 'note', 'sound', 'volume'];

function value(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function save(key, data) {
  try { localStorage.setItem(key, data); } catch {}
}
function config(alarm) {
  return Object.fromEntries(configFields.map(field => [field, alarm[field]]));
}
function encodeAlarm(alarm, action, revision) {
  return { id: alarm.id, action, revision, config: config(alarm), enabled: alarm.enabled,
    count: alarm.count, lastAt: alarm.lastAt, triggerPrice: alarm.triggerPrice };
}
export class CloudChartAlarms {
  constructor({ getClient, getOwner, readLegacy, onSnapshot, onEvent, onError }) {
    Object.assign(this, { getClient, getOwner, readLegacy, onSnapshot, onEvent, onError });
    this.device = value(deviceKey) || crypto.randomUUID();
    save(deviceKey, this.device);
    this.mode = 'checking';
    this.rows = [];
    this.ready = false;
    this.pushOwnerKey = `alfa-alarm-push-owner:v1:${this.device}`;
    this.reset();
    this.discover = this.discover.bind(this);
    this.discover();
    this.timer = setInterval(() => void this.refresh(), 12000);
    this.visibility = () => { if (document.visibilityState === 'visible') void this.refresh(); };
    document.addEventListener('visibilitychange', this.visibility);
  }
  get remote() { return this.mode === 'cloud' && this.getOwner() !== 'guest'; }
  get pending() { return this.getOwner() !== 'guest' && this.mode === 'checking'; }
  async discover() {
    try {
      const response = await fetch(configUrl, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error('Alarm yapılandırması alınamadı');
      const data = await response.json();
      this.mode = data.enabled ? 'cloud' : 'local';
      this.publicKey = data.vapidPublicKey;
      await this.refresh();
    } catch {
      if (this.mode === 'checking' && !this.stopped) this.retry = setTimeout(this.discover, 15000);
    }
  }
  reset() {
    const owner = this.getOwner();
    if (this.owner === owner) return;
    this.owner = owner;
    this.ready = false;
    this.rows = [];
    const boundOwner = value(this.pushOwnerKey);
    if (boundOwner && boundOwner !== owner) {
      save(this.pushOwnerKey, '');
      void this.unbindLocal();
    }
  }
  async unbindLocal() {
    try {
      const sw = await navigator.serviceWorker?.getRegistration('/');
      await Promise.allSettled([
        this.workerOwner(sw, ''),
        sw?.pushManager?.getSubscription().then(subscription => subscription?.unsubscribe())
      ]);
    } catch {}
  }
  async workerOwner(registration, owner) {
    const worker = registration?.active;
    if (!worker) return;
    const channel = new MessageChannel();
    try {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Bildirim hizmeti bu sekmeyle bağlantı kuramadı')), 2500);
        channel.port1.onmessage = () => { clearTimeout(timeout); resolve(); };
        worker.postMessage({ type: 'alfa-chart-alarm-bind', owner }, [channel.port2]);
      });
    } finally { channel.port1.close(); }
  }
  async rpc(name, args) {
    const client = this.getClient();
    if (!client) throw new Error('Alarm oturumu hazır değil');
    const owner = this.getOwner();
    const session = (await client.auth.getSession()).data?.session;
    if (!session?.access_token || session.user?.id !== owner || owner !== this.getOwner()) throw new Error('Alarm oturumu değişti');
    const response = await fetch(`${client.supabaseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(12000),
      headers: { apikey: client.supabaseKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args)
    });
    const body = await response.text();
    const data = body ? JSON.parse(body) : null;
    if (!response.ok) throw new Error(data?.code === '40001' ? 'Alarm başka cihazda değişti. Yeniden deneyin.' : 'Sunucu alarmı isteği tamamlanamadı');
    return data;
  }
  async refresh() {
    this.reset();
    if (!this.remote || this.stopped || document.visibilityState !== 'visible') return;
    if (this.inFlight) return this.inFlight;
    const owner = this.owner;
    const work = async () => {
      if (this.stopped || owner !== this.getOwner()) return;
      const marker = `alfa-alarm-migrated:v1:${owner}`;
      if (!value(marker)) {
        const legacy = this.readLegacy();
        for (let i = 0; i < legacy.length; i += 20) {
          await this.rpc('chart_alarm_change', { p_changes: legacy.slice(i, i + 20).map(a => encodeAlarm(a, 'import')) });
          if (owner !== this.getOwner()) return;
        }
        save(marker, '1');
      }
      const visible = document.visibilityState === 'visible' && document.hasFocus();
      const cursor = `alfa-alarm-event-cursor:v1:${owner}:${this.device}`;
      const snapshot = await this.rpc('chart_alarm_snapshot', { p_device: this.device, p_since: value(cursor), p_visible: visible });
      if (owner !== this.getOwner() || this.stopped) return;
      this.rows = snapshot.alarms;
      this.ready = true;
      this.onSnapshot(this.rows);
      if (visible) {
        save(cursor, snapshot.at);
        for (const event of snapshot.events) this.onEvent(event);
      }
    };
    const run = () => work().catch(error => {
      if (!this.ready && owner === this.getOwner()) this.onError(error.message);
    });
    this.inFlight = (navigator.locks ? navigator.locks.request(`alfa-alarm-sync:${owner}`, run) : run())
      .finally(() => { this.inFlight = null; });
    return this.inFlight;
  }
  async change(previous, next) {
    if (!this.ready || this.owner !== this.getOwner()) throw new Error('Sunucu alarmları henüz yüklenmedi');
    const byId = new Map(next.map(a => [a.id, a]));
    const original = new Map(previous.map(a => [a.id, a]));
    const changes = [];
    for (const alarm of previous) {
      const replacement = byId.get(alarm.id);
      if (!replacement) changes.push(encodeAlarm(alarm, 'delete', alarm.revision));
      else if (replacement.enabled !== alarm.enabled || (alarm.count > 0 && replacement.count === 0)) {
        changes.push(encodeAlarm(alarm, replacement.enabled ? 'resume' : 'pause', alarm.revision));
      } else if (JSON.stringify(config(alarm)) !== JSON.stringify(config(replacement))) {
        changes.push(encodeAlarm(replacement, 'save', alarm.revision));
      }
    }
    for (const alarm of next) if (!original.has(alarm.id)) changes.push(encodeAlarm(alarm, 'save'));
    if (changes.length) {
      try { await this.rpc('chart_alarm_change', { p_changes: changes }); }
      finally {
        if (this.inFlight) await this.inFlight;
        await this.refresh();
      }
    }
  }
  async setPush(enabled) {
    if (!this.remote || !this.publicKey || !globalThis.PushManager || !navigator.serviceWorker) {
      throw new Error('Web Push bu cihazda hazır değil. iOS’ta Alfa Charts’ı Ana Ekran’a ekleyin.');
    }
    const owner = this.getOwner();
    // Ask within the user gesture, before waiting on service worker/network.
    if (enabled && await Notification.requestPermission() !== 'granted') throw new Error('Bildirim izni verilmedi');
    const sw = await navigator.serviceWorker.getRegistration('/');
    if (!sw?.active) throw new Error('Bildirim hizmeti henüz hazır değil');
    let subscription = await sw.pushManager.getSubscription();
    if (owner !== this.getOwner()) throw new Error('Hesap değişti');
    if (!enabled) {
      await this.workerOwner(sw, '');
      await subscription?.unsubscribe();
      save(this.pushOwnerKey, '');
      await this.rpc('chart_alarm_device', { p_device: this.device, p_subscription: null });
      return false;
    }
    if (subscription?.options.applicationServerKey) {
      const bytes = new Uint8Array(subscription.options.applicationServerKey);
      const existingKey = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
      if (existingKey !== this.publicKey.replace(/=+$/, '')) {
        await subscription.unsubscribe();
        subscription = null;
      }
    }
    subscription ||= await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.publicKey });
    if (owner !== this.getOwner()) { await subscription.unsubscribe(); throw new Error('Hesap değişti'); }
    try {
      await this.workerOwner(sw, owner);
      if (owner !== this.getOwner()) throw new Error('Hesap değişti');
      await this.rpc('chart_alarm_device', { p_device: this.device, p_subscription: subscription.toJSON() });
      save(this.pushOwnerKey, owner);
      return true;
    } catch (error) {
      await this.unbindLocal();
      throw error;
    }
  }
  dispose() {
    this.stopped = true;
    clearInterval(this.timer); clearTimeout(this.retry);
    document.removeEventListener('visibilitychange', this.visibility);
  }
}
