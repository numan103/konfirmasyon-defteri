import { signedR } from './mentor-curve.mjs?v=10';
const API = '/api/ai?mentorTrades=1';
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
const runs = new WeakMap(), owned = new WeakMap();
const pending = new WeakMap();
const jobs = [];
let activeImages = 0;
function schedulePaint(...args) {
  jobs.push(() => paint(...args));
  queueMicrotask(pumpImages);
}
function pumpImages() {
  while (activeImages < 2 && jobs.length) {
    const job = jobs.shift(); activeImages++;
    job().finally(() => { activeImages--; pumpImages(); });
  }
}

function clear(host) {
  runs.set(host, (runs.get(host) || 0) + 1);
  for (const controller of pending.get(host) || []) controller.abort();
  pending.set(host, new Set());
  for (const url of owned.get(host) || []) URL.revokeObjectURL(url);
  owned.set(host, []);
  host.querySelector('.mentor-ba')?.remove();
}
async function paint(host, run, id, index, holder, label) {
  const controller = new AbortController();
  const valid = () => runs.get(host) === run && holder.isConnected && !controller.signal.aborted;
  if (runs.get(host) !== run) return;
  pending.get(host).add(controller);
  const failure = text => Object.assign(new Error('image_unavailable'), { userMessage:text });
  let timer, temporaryURL = '';
  holder.replaceChildren(el('span','Görsel yükleniyor…','mentor-ba-loading'));
  try {
    await Promise.race([(async()=>{
      const response = await window.siteFetch(API + '&image=' + encodeURIComponent(id) + '&index=' + index, { cache: 'no-store', signal:controller.signal });
      if (!valid()) return;
      if (!response.ok) {
        const messages = {401:'Oturum doğrulanamadı (401). Yeniden giriş yapıp dene.',403:'Bu görsel için erişim onaylanmadı (403).',404:'Kayıtlı görsel bulunamadı (404).'};
        const detail = await response.json().catch(() => ({}));
        const code = typeof detail.error === 'string' && /^[a-z_]{1,60}$/.test(detail.error) ? detail.error : '';
        throw failure(messages[response.status] || 'Görsel servisi isteği tamamlayamadı (' + response.status +
          (code ? ' · ' + code : '') + (detail.upstreamStatus ? ' · Telegram ' + detail.upstreamStatus : '') + ').');
      }
      const blob = await response.blob();
      if (!valid()) return;
      if (!/^image\/(jpeg|png|webp)$/.test(blob.type)) throw failure('Gelen dosya geçerli bir görsel değil.');
      temporaryURL = URL.createObjectURL(blob);
      const image = el('img'); image.src = temporaryURL; image.alt = label; image.decoding = 'async';
      try { await image.decode(); } catch { throw failure('Gelen dosya geçerli bir görsel değil.'); }
      if (!valid()) return;
      owned.get(host).push(temporaryURL); temporaryURL = '';
      holder.replaceChildren(image);
    })(),new Promise((resolve,reject)=>{
      timer=setTimeout(()=>{reject(failure('Görsel isteği zaman aşımına uğradı.'));controller.abort();},15000);
    }),new Promise((resolve,reject)=>{
      controller.signal.addEventListener('abort',()=>reject(failure('Görsel isteği iptal edildi.')),{once:true});
    })]);
  } catch (error) {
    if (runs.get(host) === run && holder.isConnected) {
      const message=el('span',error.userMessage || 'Görsel alınamadı.','mentor-ba-missing');
      message.setAttribute('role','status');
      const retry=el('button','Tekrar dene','mentor-ba-retry');retry.type='button';
      retry.onclick=()=>schedulePaint(host,run,id,index,holder,label);
      holder.replaceChildren(message,retry);
    }
  } finally {
    clearTimeout(timer); pending.get(host)?.delete(controller);
    if (temporaryURL) URL.revokeObjectURL(temporaryURL);
  }
}
export function renderMentorBeforeAfter(host, records) {
  if (!host) return;
  clear(host);
  const pairs = (Array.isArray(records) ? records : [])
    .filter(record => record && /^mentortrade_[a-f0-9]{64}$/.test(record.id) && Number(record.imageCount) >= 1 &&
      Number.isFinite(record.r) && Number.isFinite(record.date))
    .slice().sort((a,b) => b.date-a.date || b.id.localeCompare(a.id)).slice(0, 8);
  if (!pairs.length) return;
  const run = runs.get(host), section = el('section', undefined, 'mentor-ba');
  section.append(el('span', 'ALFA TOOL · ÖNCE / SONRA', 'mentor-ba-kicker'));
  section.append(el('h4', 'Görsel işlem sonuçları', 'mentor-ba-title'));
  section.append(el('p', 'Teyitli çiftler ve eşleşmemiş sonuç görselleri Alfa Tool ile işlem kanalından aktarıldı. Harici bağlantı yok.', 'mentor-trades-note'));
  const grid = el('div', undefined, 'mentor-ba-grid');
  for (const record of pairs) {
    const card = el('article', undefined, 'mentor-ba-card');
    const top = el('div', undefined, 'mentor-ba-top');
    const label = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: 'short' }).format(new Date(record.date * 1000));
    top.append(el('b', record.coin), el('strong', signedR(record.r), record.r >= 0 ? 'positive' : 'negative'), el('small', label));
    card.appendChild(top);
    if (record.needsReview) card.appendChild(el('p', 'Önce grafiği eşleşmedi · yalnızca sonuç görseli · teyit bekliyor.', 'mentor-ba-review'));
    const pair = el('div', undefined, 'mentor-ba-pair' + (Number(record.imageCount) >= 2 ? '' : ' mentor-ba-single'));
    const shots = Number(record.imageCount) >= 2 ? [[1, 'ÖNCE · İlk grafik'], [0, 'SONRA · Sonuç']] : [[0, 'SONRA · Sonuç']];
    for (const [index, caption] of shots) {
      const figure = el('figure', undefined, 'mentor-ba-shot');
      const frame = el('div', undefined, 'mentor-ba-frame');
      frame.appendChild(el('span', 'Görsel yükleniyor…', 'mentor-ba-loading'));
      figure.append(frame, el('figcaption', caption));
      pair.appendChild(figure);
      schedulePaint(host, run, record.id, index, frame, record.coin + ' ' + caption);
    }
    card.appendChild(pair); grid.appendChild(card);
  }
  section.appendChild(grid); host.appendChild(section);
}
