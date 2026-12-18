import { mentorResultSummary, roundMentorR } from './mentor-feed-model.mjs?v=6';
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
export const signedR = n => {
  const value = roundMentorR(n);
  return (value > 0 ? '+' : '') + new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(value) + 'R';
};
export function renderMentorCurve(host, summary) {
  host.replaceChildren();
  host.append(el('span', 'MENTORSHIP · SONUÇLANAN İŞLEMLER', 'mentor-trades-kicker'));
  const headline = el('div', undefined, 'mentor-curve-headline');
  headline.append(el('strong', signedR(summary.netR), summary.netR >= 0 ? 'positive' : 'negative'), el('span', summary.count + ' kayıt · ' + summary.wins + ' artı / ' + summary.losses + ' eksi / ' + summary.flat + ' başa baş'));
  host.append(headline);
  if (summary.feePerTradeR) host.append(el('p', `Tahmini net ${signedR(summary.netR)} · Brüt ${signedR(summary.grossR)} · Komisyon ${signedR(-summary.commissionR)} (${signedR(-summary.feePerTradeR)} / işlem)`, 'mentor-trades-note'));
  const series = summary.series || [];
  if (series.length) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 440 160'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Günlük kapanışlarla kümülatif R eğrisi. Başlangıç 0R, son değer ' + signedR(summary.netR));
    svg.classList.add('mentor-curve-svg');
    const values = [0, ...series.map(p => p.cumulativeR)], min = Math.min(...values), max = Math.max(...values), range = max - min || 1;
    const times = series.map(p => Date.parse(p.day + 'T00:00:00+03:00'));
    times.unshift(times[0] - 86400000);
    const x = i => 46 + (times[i] - times[0]) / (times.at(-1) - times[0] || 1) * 382;
    const y = v => 130 - (v - min) / range * 112;
    for (const value of [...new Set([min, 0, max])]) {
      const line = document.createElementNS(ns, 'line');
      for (const [key, val] of Object.entries({ x1: 46, x2: 428, y1: y(value), y2: y(value), stroke: 'currentColor', 'stroke-opacity': value === 0 ? .35 : .12, 'stroke-dasharray': '4 4' })) line.setAttribute(key, String(val));
      const label = document.createElementNS(ns, 'text'); label.setAttribute('x', '1'); label.setAttribute('y', String(y(value) + 4)); label.setAttribute('fill', 'currentColor'); label.setAttribute('font-size', '10'); label.textContent = signedR(value);
      svg.append(line, label);
    }
    const line = document.createElementNS(ns, 'path');
    line.setAttribute('d', values.map((v,i) => (i ? 'L' : 'M') + x(i).toFixed(2) + ',' + y(v).toFixed(2)).join(' '));
    line.setAttribute('fill', 'none'); line.setAttribute('stroke', summary.netR >= 0 ? '#59d6ad' : '#f28a91'); line.setAttribute('stroke-width', '2.5'); line.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(line); host.appendChild(svg);
    const dates = el('div', undefined, 'mentor-curve-dates'); dates.append(el('span', summary.from), el('span', summary.to)); host.appendChild(dates);
  } else host.append(el('p', 'Eşleşmesi teyitli sonuçlar geldikçe eğri oluşacak.'));
  host.append(el('p', 'Günlük kümülatif R · başlangıç 0R · artı, eksi ve başa baş sonuçlar dahil. Yalnızca aktarılan kayıtlar; tam işlem geçmişi veya doğrulanmış getiri değildir.', 'mentor-trades-note'));
}
const EVALUATION_START = Date.parse('2026-11-01T00:00:00+03:00') / 1000;
const dayKey = date => new Intl.DateTimeFormat('en-CA', { timeZone:'Europe/Istanbul', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date(date * 1000));
const dayLabel = date => new Intl.DateTimeFormat('tr-TR', { timeZone:'Europe/Istanbul', day:'2-digit', month:'short' }).format(new Date(date * 1000));
export function evaluationRecords(records) {
  return (Array.isArray(records) ? records : [])
    .filter(r => r && !r.needsReview && Number.isFinite(r.date) && r.date >= EVALUATION_START &&
      typeof r.coin === 'string' && /^[A-Z][A-Z0-9]{1,14}$/.test(r.coin) && Number.isFinite(r.r) && Math.abs(r.r) <= 100)
    .sort((a,b) => a.date - b.date || a.coin.localeCompare(b.coin));
}
export function renderMentorEvaluation(host, records, opts = {}) {
  const picked = evaluationRecords(records);
  const summary = opts.summary || mentorResultSummary(picked);
  const cumulative = new Map((summary.series || []).map(point => [point.day, point.cumulativeR]));
  host.replaceChildren();
  host.append(el('span', opts.summary ? 'TÜM GEÇMİŞ · TEYİTLİ SONUÇLAR' : '1 KASIM · TEYİTLİ SONUÇLAR', 'mentor-trades-kicker'));
  host.append(el('h3', opts.title || 'Kümülatif sonuç değerlendirmesi', 'mentor-eval-title'));
  const headline = el('div', undefined, 'mentor-curve-headline');
  headline.append(el('strong', signedR(summary.netR), summary.netR >= 0 ? 'positive' : 'negative'),
    el('span', summary.count + ' sonuç · ' + summary.wins + ' artı / ' + summary.losses + ' eksi'));
  host.append(headline);
  if (!summary.count) {
    host.append(el('p', 'Henüz teyit edilmiş sonuç yok.', 'mentor-trades-note'));
    return;
  }
  const curve = el('div', undefined, 'mentor-eval-curve');
  renderMentorCurve(curve, summary);
  curve.querySelector('.mentor-trades-kicker')?.remove();
  curve.querySelector('.mentor-curve-headline')?.remove();
  host.appendChild(curve);
  if (!picked.length) host.append(el('p', 'Listelenen dönemde teyit edilmiş sonuç yok. Kümülatif R tüm geçmişi içerir.', 'mentor-trades-note'));
  const byDay = new Map();
  for (const record of picked) {
    const key = dayKey(record.date);
    if (!byDay.has(key)) byDay.set(key, { day:key, date:record.date, delta:0, coins:[] });
    const group = byDay.get(key);
    group.delta += Math.round(roundMentorR(record.r) * 100) - Math.round((summary.feePerTradeR || 0) * 100);
    group.coins.push(record);
  }
  const list = el('div', undefined, 'mentor-eval-list');
  for (const group of [...byDay.values()].reverse()) {
    const row = el('div', undefined, 'mentor-eval-row');
    const when = el('div', undefined, 'mentor-eval-when');
    when.append(el('strong', dayLabel(group.date)), el('small', group.day));
    const moves = el('div', undefined, 'mentor-eval-moves');
    for (const record of group.coins) {
      const chip = el('span', undefined, 'mentor-eval-chip');
      chip.append(el('b', record.coin), el('em', signedR(record.r), record.r >= 0 ? 'positive' : 'negative'));
      moves.appendChild(chip);
    }
    const totals = el('div', undefined, 'mentor-eval-totals');
    totals.append(el('strong', signedR(group.delta / 100), group.delta >= 0 ? 'positive' : 'negative'),
      el('small', 'kümülatif ' + signedR(cumulative.get(group.day) || 0)));
    row.append(when, moves, totals); list.appendChild(row);
  }
  host.appendChild(list);
  host.append(el('p', (opts.summary ? 'Tüm geçmiş kümülatif R’da korunur; aşağıdaki liste en son kayıtları gösterir.' : '1 Kasım 2026 — bugün · yalnızca aktarılmış ve eşleşmesi teyitli sonuçlar.') + ' Eksiksiz işlem geçmişi, bağımsız doğrulanmış getiri veya kazanç garantisi değildir.', 'mentor-trades-note'));
}
export function resultTeasers(host, records) {
  host.replaceChildren();
  const confirmed = (Array.isArray(records) ? records : []).filter(record => record && !record.needsReview);
  if (!confirmed.length) { host.append(el('p', 'Henüz yayımlanabilir sonuç yok.')); return; }
  const list = el('div', undefined, 'mentor-results-list');
  for (const record of confirmed.slice(0, 8)) {
    const row = el('div', undefined, 'mentor-result-row');
    row.append(el('b', record.coin), el('span', 'Sonuç'), el('strong', signedR(record.r), record.r >= 0 ? 'positive' : 'negative'),
      el('small', new Date(record.date * 1000).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })));
    list.appendChild(row);
  }
  host.appendChild(list);
}
