import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { altcDay, altcAdmission, ALTC_MIN_GAP_MS, isReservationFile, reservationRowOrNull } from '../lib/altcoin-delivery-policy.mjs';

const time = s => Date.parse(s);
test('Istanbul day resets at local midnight, but spacing survives rollover', () => {
  const a=time('2026-12-27T20:50:00Z'), b=time('2026-12-27T21:05:00Z');
  assert.equal(altcDay(a),'20261227');
  assert.equal(altcDay(b),'20261228');
  assert.equal(altcAdmission(b,'LINKUSDT',[{at:a,symbol:'SUIUSDT'}]).reason,'spacing');
  assert.equal(altcAdmission(b+ALTC_MIN_GAP_MS,'LINKUSDT',[{at:a,symbol:'SUIUSDT'}]).ok,true);
});
test('max two slots per day includes uncertain sends and repeated symbols cannot bypass guard', () => {
  const now=time('2026-12-28T19:00:00Z');
  const prior=[{at:now-9*3600000,symbol:'SUIUSDT',state:'sent'},
    {at:now-7*3600000,symbol:'LINKUSDT',state:'attempting'}];
  assert.equal(altcAdmission(now,'NEARUSDT',prior).reason,'daily_limit');
  assert.equal(altcAdmission(now+24*3600000,'SUIUSDT',prior).reason,'same_symbol_cooldown');
  assert.equal(altcAdmission(now,'BTCUSDT',[]).reason,'invalid_request');
});
test('result receipt files without `at` never break admission math in sender', () => {
  const files = ['20261228-LINKUSDT.json', 'result-3001.json', '.send.lock', 'notes.txt'];
  assert.deepEqual(files.filter(isReservationFile), ['20261228-LINKUSDT.json']);
  const now = time('2026-12-29T19:00:00Z');
  const rows = [
    { at: now - 2 * 3600000, symbol: 'LINKUSDT', state: 'sent' },
    { state: 'sent', symbol: 'LINKUSDT', messageId: 3002, replyTo: 3001, hitAt: now - 3600000, result: 'tp' },
    { broken: true },
  ];
  const previous = rows.map(reservationRowOrNull).filter(Boolean);
  assert.equal(previous.length, 1);
  const decision = altcAdmission(now, 'NEARUSDT', previous);
  assert.equal(decision.reason, 'spacing'); // does not throw on undefined `at`
  const src = fs.readFileSync(new URL('../scripts/altcoin-send-reviewed.mjs', import.meta.url), 'utf8');
  assert.match(src, /isReservationFile\(name\)/);
  assert.match(src, /reservationRowOrNull\(/);
});
