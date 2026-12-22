import { mentorCategory, mentorDescription } from './mentor-feed-model.mjs?v=6';
import { renderMentorCurve, signedR } from './mentor-curve.mjs?v=10';
const API = '/api/ai?mentorTrades=1';
const page = document.getElementById('page-alfatrading');
const root = document.createElement('section'); root.className = 'mentor-trades'; root.hidden = true;
page?.insertBefore(root, page.querySelector('.at-filters') || page.querySelector('#at-feed') || null);
let owner = '', generation = 0, loading = false, lastLoad = 0, index = 0, urls = [];
let category = 'all', coin = '', month = 'all', observers = [], imageQueue = [], inFlight = 0;
const ENTRIES_KEY = 'alfa-mentor-entries:v1';
let entriesCollapsed = false;
try { entriesCollapsed = localStorage.getItem(ENTRIES_KEY) === '1'; } catch {}
const monthLabel = key => {
  if (key === 'all') return 'Tüm geçmiş';
  const [y, m] = String(key).split('-').map(Number);
  return new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, 15)));
};
const currentMonthKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit' }).format(new Date());
const imageControllers = new Set();
const labels = { all: 'Tümü', trade: 'İşlemler', bias: 'Bias görüşleri', result: 'Sonuçlar', post: 'Analiz / Onchain' };
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
const btn = (text, action) => { const n = el('button', text, 'btn'); n.type = 'button'; n.onclick = action; return n; };
function applyEntries() {
  const grid = root.querySelector('.mentor-trades-grid'), pager = root.querySelector('.mentor-trades-pager');
  if (grid) grid.hidden = entriesCollapsed;
  if (pager) pager.hidden = entriesCollapsed;
  root.querySelectorAll('.mentor-entries-toggle').forEach(button => {
    button.textContent = entriesCollapsed ? 'Kayıtları göster ▾' : 'Kayıtları gizle ▴';
    button.setAttribute('aria-expanded', String(!entriesCollapsed));
  });
}
function toggleEntries() {
  entriesCollapsed = !entriesCollapsed;
  try { localStorage.setItem(ENTRIES_KEY, entriesCollapsed ? '1' : '0'); } catch {}
  applyEntries();
}
function userId() { try { return AUTH.user?.id || ''; } catch { return ''; } }
function active() { return !!userId() && document.body.dataset.page === 'alfatrading' && !document.body.classList.contains('landed'); }
function clear() {
  generation++; root.replaceChildren(); root.hidden = true;
  for (const controller of imageControllers) controller.abort();
  imageControllers.clear();
  for (const url of urls) URL.revokeObjectURL(url);
  urls = []; loading = false; lastLoad = 0;
  for (const observer of observers) observer.disconnect();
  observers = []; imageQueue = [];
  document.querySelectorAll('dialog.mentor-image-dialog').forEach(dialog => { dialog.close(); dialog.remove(); });
}
function pumpImages() {
  while (inFlight < 2 && imageQueue.length) {
    const job = imageQueue.shift(); inFlight++;
    job().finally(() => { inFlight--; pumpImages(); });
  }
}
function lazyImage(figure, record, i, valid) {
  const placeholder = el('p', 'Fotoğraf görüntülendiğinde yüklenecek…');
  const caption = el('figcaption', i ? 'İlk işlem görseli' : 'Paylaşım görseli'); figure.append(placeholder, caption);
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    const job = async () => {
      if (!valid()) return;
      placeholder.textContent = 'Fotoğraf yükleniyor…';
      const controller = new AbortController();
      imageControllers.add(controller);
      let timer, temporaryURL = '';
      const failure = message => Object.assign(new Error('image_unavailable'), { userMessage: message });
      try {
        await Promise.race([(async () => {
        const response = await window.siteFetch(API + '&image=' + encodeURIComponent(record.id) + '&index=' + i, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) {
          const messages = {401:'Oturum doğrulanamadı (401). Yeniden giriş yapıp dene.',403:'Görsele erişim onaylanmadı (403).',404:'Kayıtlı görsel bulunamadı (404).'};
          const detail = await response.json().catch(() => ({}));
          const code = typeof detail.error === 'string' && /^[a-z_]{1,60}$/.test(detail.error) ? detail.error : '';
          throw failure(messages[response.status] || 'Fotoğraf servisi isteği tamamlayamadı (' + response.status +
            (code ? ' · ' + code : '') + (detail.upstreamStatus ? ' · Telegram ' + detail.upstreamStatus : '') + ').');
        }
        const blob = await response.blob(); if (!valid() || controller.signal.aborted) return;
        if (!/^image\/(jpeg|png|webp)$/.test(blob.type)) throw failure('Gelen dosya geçerli bir görsel değil.');
        temporaryURL = URL.createObjectURL(blob);
        const img = el('img'); img.src = temporaryURL; img.alt = record.coin + (i ? ' ilk işlem grafiği' : ' paylaşım grafiği'); img.decoding = 'async';
        try { await img.decode(); } catch { throw failure('Gelen dosya geçerli bir görsel değil.'); }
        if (!valid() || controller.signal.aborted) return;
        const url = temporaryURL; temporaryURL = ''; urls.push(url);
        const button = btn('', () => {
          const dialog = el('dialog', undefined, 'mentor-image-dialog'), full = el('img');
          full.src = url; full.alt = img.alt;
          dialog.append(btn('Kapat', () => dialog.close()), full); dialog.addEventListener('close', () => dialog.remove());
          document.body.appendChild(dialog); dialog.showModal();
        });
        button.className = 'mentor-image-open'; button.setAttribute('aria-label', record.coin + ' grafiğini büyüt'); button.appendChild(img);
        placeholder.replaceWith(button);
        })(), new Promise((resolve, reject) => {
          timer = setTimeout(() => { reject(failure('Fotoğraf isteği zaman aşımına uğradı.')); controller.abort(); }, 15000);
        }), new Promise((resolve, reject) => {
          controller.signal.addEventListener('abort', () => reject(failure('Fotoğraf isteği iptal edildi.')), { once: true });
        })]);
      } catch (error) {
        if (!valid()) return;
        const retry = btn('Tekrar dene', () => { if (valid()) { imageQueue.push(job); pumpImages(); } });
        placeholder.replaceChildren(document.createTextNode((error.userMessage || 'Fotoğraf alınamadı.') + ' '), retry);
      } finally {
        clearTimeout(timer); imageControllers.delete(controller);
        if (temporaryURL) URL.revokeObjectURL(temporaryURL);
      }
    };
    imageQueue.push(job); pumpImages();
  }, { rootMargin: '120px' });
  observers.push(observer); observer.observe(figure);
}
async function request(body, suffix = '') {
  const response = await window.siteFetch(API + suffix, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  if (!response.ok) throw new Error('İstek tamamlanamadı (' + response.status + ').');
  const data = await response.json();
  if (!data.ok) throw new Error('İşlem tamamlanamadı.');
  return data;
}
async function load(force = false) {
  if (!active() || loading || (!force && Date.now() - lastLoad < 60000)) return;
  clear(); root.hidden = false; loading = true;
  const run = generation, uid = userId();
  const valid = () => run === generation && uid === userId() && active();
  const head = el('div', undefined, 'mentor-trades-head');
  const title = el('div');
  title.append(el('span', 'MENTORSHIP', 'mentor-trades-kicker'), el('h2', 'Trader Ahmet · İşlem Akışı'));
  head.append(title, btn('Yenile', () => load(true)));
  root.append(head, el('p', 'İşlem = aktif pozisyon · Bias = yön görüşü · Analiz / Onchain = zincir ve grafik yorumu · Sonuç = kapanmış R. R değerleri paylaşılan sonuçlardır; bağımsız doğrulanmış getiri veya kazanç garantisi değildir.', 'mentor-trades-note'));
  const status = el('p', 'Yükleniyor…'); status.setAttribute('role', 'status'); root.appendChild(status);
  try {
    const data = await request(null, '&page=' + index + '&category=' + category + '&coin=' + encodeURIComponent(coin) + (month ? '&month=' + encodeURIComponent(month) : ''));
    if (!valid()) return;
    const member = data.access === 'member';
    const daily = data.access === 'daily';
    document.body.dataset.mentorAccess = member ? 'member' : daily ? 'daily' : 'results';
    const filters = el('div', undefined, 'mentor-trades-filters');
    for (const [kind, label] of Object.entries(labels)) {
      const button = btn(label + (data.counts?.[kind] != null ? ' · ' + data.counts[kind] : ''), () => { category = kind; index = 0; load(true); });
      button.setAttribute('aria-pressed', String(category === kind)); button.disabled = daily || (!member && !['all','result'].includes(kind));
      filters.appendChild(button);
    }
    if (member) {
      const input = el('input'); input.placeholder = 'Sembol ara'; input.value = coin; input.setAttribute('aria-label', 'Mentorship sembol ara');
      const apply = () => { coin = input.value.trim().toUpperCase().slice(0,20); index = 0; load(true); };
      input.onkeydown = event => { if (event.key === 'Enter') apply(); };
      filters.append(input, btn('Ara', apply));
      const entriesToggle = btn('', () => toggleEntries());
      entriesToggle.className = 'btn mentor-entries-toggle';
      entriesToggle.setAttribute('aria-expanded', String(!entriesCollapsed));
      filters.appendChild(entriesToggle);
    } else {
      const upsell = el('a', 'Tam işlem akışı için Breakout veya Propr’dan 10K ve üzeri fonunu doğrulat →');
      upsell.href = '?page=eduplans'; upsell.className = 'mentor-preview-cta'; upsell.dataset.nav = ''; root.appendChild(upsell);
    }
    const monthsRow = el('div', undefined, 'mentor-months');
    const monthKeys = data.months?.length > 1 ? ['all', ...data.months] : [];
    if (monthKeys.length && !daily) {
      monthsRow.appendChild(el('span', 'Listeyi filtrele', 'mentor-months-lbl'));
      const cur = currentMonthKey();
      for (const key of monthKeys) {
        const button = btn(monthLabel(key) + (key === cur ? ' · bu ay' : ''), () => { month = key; index = 0; load(true); });
        button.setAttribute('aria-pressed', String((data.month || cur) === key));
        monthsRow.appendChild(button);
      }
      root.appendChild(monthsRow);
    }
    root.appendChild(filters);
    const monthNote = daily
      ? 'Günde ücretsiz 1 işlem gösteriliyor. Tam akış Breakout veya Propr’dan 10K ve üzeri fon doğrulamasıyla açılır; eski kayıtlar fonlu üyeler için saklanır.'
      : data.month === 'all'
        ? 'Tüm geçmiş gösteriliyor. Kümülatif eğri listenin altında tüm kayıtları içerir.'
        : monthLabel(data.month) + ' işlemleri gösteriliyor. Kümülatif eğri tüm geçmişi kapsar.';
    root.appendChild(el('p', monthNote, 'mentor-trades-note'));
    status.textContent = data.records.length ? '' : daily ? 'Bugün gösterilecek ücretsiz işlem yok.' : (data.month === 'all' ? 'Bu kategoride henüz paylaşım yok.' : monthLabel(data.month || currentMonthKey()) + ' içinde bu kategoride henüz paylaşım yok.');
    const grid = el('div', undefined, 'mentor-trades-grid'); root.appendChild(grid);
    for (const record of data.records) {
      const card = el('article', undefined, 'mentor-trade'); card.dataset.mentorTrade = record.id;
      if (Number.isFinite(record.date)) card.dataset.contentPublishedAt = new Date(record.date * 1000).toISOString();
      const top = el('div', undefined, 'mentor-trade-title');
      const kind = mentorCategory(record);
      const name = el('div'); name.append(el('h3', record.coin), el('span', kind === 'result' ? 'Sonuç' : labels[kind], 'mentor-category'));
      const fold = document.createElement('button');
      fold.type = 'button'; fold.className = 'mentor-trade-fold'; fold.setAttribute('aria-expanded', String(!entriesCollapsed));
      fold.setAttribute('aria-label', 'Kaydı aç veya kapat'); fold.textContent = '⌄';
      fold.onclick = () => {
        card.classList.toggle('collapsed');
        fold.setAttribute('aria-expanded', String(!card.classList.contains('collapsed')));
      };
      top.append(name, kind === 'result' ? el('strong', signedR(record.r), record.r >= 0 ? 'positive' : 'negative') : el('span', kind === 'trade' ? 'Aktif' : 'Analiz', 'mentor-category'), fold);
      card.append(top, el('small', new Date(record.date * 1000).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) + ' · TSİ'));
      const body = el('div', undefined, 'mentor-trade-body'); card.appendChild(body);
      if (record.needsReview) body.appendChild(el('p', 'İlk işlem eşleşmesi teyit bekliyor. Bu sonuç otomatik olarak başka bir işleme bağlanmadı.', 'mentor-trade-review'));
      const description = (member || daily) ? mentorDescription(record) : '';
      if (description) body.appendChild(el('p', description, 'mentor-trade-text'));
      const imageCount = (member || daily) ? Math.min(2, record.imageCount || 0) : 0;
      if (imageCount) {
        const media = el('div', undefined, 'mentor-trade-media');
        const mediaDetails = el('details', undefined, 'mentor-media-details');
        mediaDetails.open = true;
        mediaDetails.append(el('summary', 'Görseller (' + imageCount + ')'), media);
        body.appendChild(mediaDetails);
        for (let i = 0; i < imageCount; i++) {
          const figure = el('figure');
          if (i) {
            const details = el('details'); details.append(el('summary', 'İlk işlem görselini göster'), figure); media.appendChild(details);
          } else media.appendChild(figure);
          lazyImage(figure, record, i, valid);
        }
      }
      const link = el('a', 'Telegram kaynağı ↗');
      // Only exact allowlisted source URLs are navigable.
      if ((member || daily) && /^https:\/\/t\.me\/alfakasim\/6\/\d+$/.test(record.link)) { link.href = record.link; link.target = '_blank'; link.rel = 'noopener noreferrer'; body.appendChild(link); }
      grid.appendChild(card);
    }
    if (!daily) {
      const pager = el('div', undefined, 'mentor-trades-head mentor-trades-pager');
      const prev = btn('← Önceki', () => { index--; load(true); }); prev.disabled = index === 0;
      const next = btn('Sonraki →', () => { index++; load(true); }); next.disabled = !data.more;
      pager.append(prev, el('small', 'Liste sayfası ' + (index + 1) + ' · Kümülatif sonuç listenin altında.'), next);
      root.appendChild(pager);
    }
    if (typeof SITE !== 'undefined' && SITE.admin && window.siteIsAdmin?.()) {
      const controls = el('div', undefined, 'mentor-trades-admin');
      const feedback = el('p'); feedback.setAttribute('role', 'status');
      const describeConnection = out => {
        const issues = [];
        if (out.webhookConflict) issues.push('Bot başka bir webhook adresine bağlı; bu siteye mesaj teslim edilemiyor.');
        else if (!out.connected) issues.push('Bu sitenin bot bağlantısı etkin değil.');
        if (!out.readable) issues.push('Botun Mentorship konusunu okuma yetkisi yok.');
        if (!out.messagesEnabled) issues.push('Yeni mesaj teslimi kapalı.');
        if (!out.editsEnabled) issues.push('Mesaj düzenlemeleri kapalı.');
        if (out.pendingUpdates) issues.push('Bekleyen Telegram güncellemesi: ' + out.pendingUpdates + '.');
        if (out.lastDeliveryErrorAt) issues.push('Telegram son teslim hatası: ' +
          new Date(out.lastDeliveryErrorAt * 1000).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) + ' TSİ.');
        const connection = issues.length ? issues.join(' ') : 'Bot bağlı; yeni mesajlar ve düzenlemeler açık. Bu durum geçmiş mesajların aktarılmış olduğunu doğrulamaz.';
        const last = out.lastIngest;
        const reasons = {
          result_saved: 'Sonuç kaydedildi', post_saved: 'Sonuç olarak değil, işlem/analiz olarak kaydedildi',
          missing_pair_prefix: 'Atlandı: mesaj desteklenen pariteyle başlamıyor',
          missing_chart: 'Atlandı: mesajda veya doğrulanmış yanıtında grafik yok',
          unrecognized_format: 'Atlandı: paylaşım biçimi tanınmadı',
        };
        return connection + (last ? ' Son alınan mesaj #' + last.messageId + ': ' +
          (reasons[last.reason] || 'Durum bilinmiyor') + ' · ' + (last.count || 0) + ' kayıt.' :
          ' Henüz teslim kaydı yok; bu kontrol eski mesajların alınmış olduğunu kanıtlamaz.');
      };
      const check = btn('Bot durumunu kontrol et', async () => {
        check.disabled = true; feedback.textContent = 'Teslim durumu kontrol ediliyor…';
        try {
          const out = await request({ op: 'status' });
          if (valid()) feedback.textContent = describeConnection(out);
        } catch { if (valid()) feedback.textContent = 'Bot durumu okunamadı; sunucu bağlantısını kontrol et.'; }
        finally { check.disabled = false; }
      });
      const connect = btn('Bot bağlantısını doğrula / etkinleştir', async () => {
        connect.disabled = true; feedback.textContent = 'Kontrol ediliyor…';
        try {
          const out = await request({ op: 'connect' });
          if (valid()) feedback.textContent = describeConnection(out);
        } catch { if (valid()) feedback.textContent = 'Bağlantı kurulamadı. Botun Mentorship grubunda yönetici olduğunu ve sunucu ayarlarını kontrol et.'; }
        finally { connect.disabled = false; }
      });
      const input = el('input'); input.placeholder = 'Mentorship sonuç mesajı bağlantısı'; input.setAttribute('aria-label', input.placeholder);
      const importButton = btn('Geçmiş mesajı aktar', async () => {
        const match = input.value.trim().match(/^https:\/\/t\.me\/alfakasim\/6\/(\d+)$/);
        if (!match) { feedback.textContent = 'Yalnızca alfakasim / 6 başlığındaki sonuç bağlantısını gir.'; return; }
        importButton.disabled = true;
        try {
          const out = await request({ op: 'import', ids: [Number(match[1])] });
          if (valid()) feedback.textContent = out.results[0]?.count ? 'Aktarıldı. Yenile ile görüntüle.' : 'Yazar, başlık veya R sonucu doğrulanamadığı için aktarılmadı.';
        } catch { if (valid()) feedback.textContent = 'Aktarım tamamlanamadı; yeniden deneyebilirsin.'; }
        finally { importButton.disabled = false; }
      });
      controls.append(check, connect, input, importButton, feedback); root.appendChild(controls);
    }
    if (data.summary) {
      const curve = el('div', undefined, 'mentor-curve mentor-trades-cumulative');
      renderMentorCurve(curve, data.allTimeSummary || data.summary);
      root.appendChild(curve);
    }
    if (data.monthly?.length) {
      const box = el('section', undefined, 'mentor-monthly');
      const monthHead = el('div', undefined, 'mentor-monthly-head');
      monthHead.append(el('h3', 'Aylık net R', 'mentor-monthly-title'));
      const monthToggle = btn('', () => toggleEntries());
      monthToggle.className = 'btn mentor-entries-toggle';
      monthToggle.setAttribute('aria-expanded', String(!entriesCollapsed));
      monthHead.appendChild(monthToggle);
      box.appendChild(monthHead);
      const grid = el('div', undefined, 'mentor-monthly-grid');
      for (const row of data.monthly) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'mentor-monthly-row' + (row.month === data.month ? ' on' : '');
        item.append(el('span', monthLabel(row.month), 'mentor-monthly-name'),
          el('strong', signedR(row.netR), row.netR >= 0 ? 'positive' : 'negative'),
          el('small', row.count + ' sonuç · ' + row.wins + 'A / ' + row.losses + 'E'));
        item.setAttribute('aria-label', monthLabel(row.month) + ' ' + signedR(row.netR) + ' net R, listeyi filtrele');
        item.onclick = () => { month = row.month === month ? 'all' : row.month; index = 0; load(true); };
        grid.appendChild(item);
      }
      box.appendChild(grid);
      box.appendChild(el('p', 'Net R: aktarılan ve eşleşmesi teyitli sonuçlar; işlem başına komisyon düşülür. Eksiksiz işlem geçmişi değildir.', 'mentor-monthly-note'));
      root.appendChild(box);
    }
    applyEntries();
    lastLoad = Date.now();
  } catch (error) {
    if (valid()) status.textContent = /\(401\)/.test(String(error?.message || ''))
      ? 'Oturumun süresi dolmuş görünüyor. Çıkış yapıp aynı hesapla tekrar giriş dene.'
      : 'Mentorship akışı alınamadı. Girişini kontrol edip tekrar dene.';
  } finally { if (run === generation) loading = false; }
}
function context() {
  const uid = userId() + ':' + (typeof SITE !== 'undefined' ? SITE.tier + ':' + SITE.admin : '');
  if (owner !== uid) { owner = uid; index = 0; category = 'all'; month = 'all'; clear(); }
  if (!active()) { clear(); return; }
  load();
}
if (page) {
  new MutationObserver(context).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-page'] });
  window.addEventListener('focus', context);
  window.addEventListener('pagehide', clear);
  window.AlfaMentorTrades = { refreshContext: context };
  context();
}
