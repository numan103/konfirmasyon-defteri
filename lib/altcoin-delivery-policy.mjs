// Istanbul trading-day admission for the human-reviewed OKX altcoin workflow.
// A reservation consumes a slot even if Telegram's result is ambiguous.
export const ALTC_DAY_LIMIT = 2;
export const ALTC_MIN_GAP_MS = 6 * 3600000;
export const altcDay = at => new Date(at + 3 * 3600000).toISOString().slice(0, 10).replaceAll('-', '');

// Result receipts (result-<messageId>.json) live in the same directory and carry
// hitAt/messageId instead of a send `at`; they must never enter admission math.
export function isReservationFile(name) {
  return typeof name === 'string' && name.endsWith('.json') && !name.startsWith('result-');
}
export function reservationRowOrNull(row) {
  return row && Number.isSafeInteger(row.at) && typeof row.symbol === 'string' ? row : null;
}

export function altcAdmission(now, symbol, previous, { minGapMs = ALTC_MIN_GAP_MS } = {}) {
  if (!Number.isSafeInteger(now) || !/^[A-Z0-9]{2,15}USDT$/.test(symbol) || symbol === 'BTCUSDT')
    return { ok:false, reason:'invalid_request' };
  const day = altcDay(now);
  const today = previous.filter(p => altcDay(p.at) === day);
  if (today.length >= ALTC_DAY_LIMIT) return { ok:false, reason:'daily_limit' };
  if (previous.some(p => p.symbol === symbol && now - p.at < 48 * 3600000))
    return { ok:false, reason:'same_symbol_cooldown' };
  if (previous.some(p => now - p.at < minGapMs))
    return { ok:false, reason:'spacing' };
  return { ok:true, day, slot:today.length + 1 };
}
