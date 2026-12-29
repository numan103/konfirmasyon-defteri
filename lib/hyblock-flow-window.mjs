// Istanbul is UTC+3 year-round. Start one minute before each complete
// 15-minute sample, and stop after the closed sample has been archived.
const istanbulMinute = ms => {
  const d = new Date(ms + 3 * 3600000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

export function hyblockFlowWindow(ms) {
  if (!Number.isFinite(ms)) return false;
  const minute = istanbulMinute(ms);
  return (minute >= 8 * 60 + 44 && minute < 9 * 60 + 1) ||
    (minute >= 15 * 60 + 14 && minute < 15 * 60 + 31);
}

export function hyblockArchiveSlot(ms) {
  if (!Number.isFinite(ms)) return false;
  return [2, 17, 32, 47].includes(new Date(ms).getUTCMinutes());
}

// Extra publish attempts inside the SAME 15-minute report buckets (09:00 and 15:30 TSİ).
// `slot()` floors `end` to 15m, so end/clock and Supabase claim keys are identical;
// channels already claimed skip before Telegram (409) and are never double-posted.
// These minutes sit outside hyblockFlowWindow and do not touch the WebSocket DO.
export function hyblockReportRetrySlot(ms) {
  if (!Number.isFinite(ms)) return false;
  const d = new Date(ms);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  return (h === 6 && (m === 5 || m === 10)) || (h === 12 && (m === 35 || m === 40));
}
