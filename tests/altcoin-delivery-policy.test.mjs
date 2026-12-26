import test from 'node:test';
import assert from 'node:assert/strict';
import { altcDay, altcAdmission, ALTC_MIN_GAP_MS } from '../lib/altcoin-delivery-policy.mjs';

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
