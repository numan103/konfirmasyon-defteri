import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hyblockFlowWindow, hyblockArchiveSlot, hyblockReportRetrySlot } from '../lib/hyblock-flow-window.mjs';
import { slot } from '../lib/hyblock.mjs';

const instant = time => Date.parse(`2026-12-26T${time}:00Z`);

test('Bybit connection runs only around existing 09:00 and 15:30 Istanbul reports', () => {
  assert.equal(hyblockFlowWindow(instant('05:43')), false); // 08:43 TSİ
  assert.equal(hyblockFlowWindow(instant('05:44')), true);
  assert.equal(hyblockFlowWindow(instant('06:00')), true);
  assert.equal(hyblockFlowWindow(instant('06:01')), false);
  assert.equal(hyblockFlowWindow(instant('12:13')), false); // 15:13 TSİ
  assert.equal(hyblockFlowWindow(instant('12:14')), true);
  assert.equal(hyblockFlowWindow(instant('12:30')), true);
  assert.equal(hyblockFlowWindow(instant('12:31')), false);
  assert.equal(hyblockFlowWindow(instant('16:00')), false);
});

test('new connection-only triggers do not duplicate existing archive/report calls', () => {
  assert.equal(hyblockArchiveSlot(instant('05:44')), false);
  assert.equal(hyblockArchiveSlot(instant('12:14')), false);
  assert.equal(hyblockArchiveSlot(instant('06:02')), true);
  assert.equal(hyblockArchiveSlot(instant('12:32')), true);
  assert.equal(hyblockArchiveSlot(instant('06:44')), false);
});

test('Hyblock consumes only one Cloudflare free-tier cron trigger', () => {
  const config = readFileSync(new URL('../cron/hyblock/wrangler.toml', import.meta.url), 'utf8');
  assert.match(config, /^crons = \["\* \* \* \* \*"\]$/m);
});

test('report retry minutes stay inside the publish buckets and outside archive/flow windows', () => {
  assert.equal(hyblockReportRetrySlot(instant('06:05')), true);
  assert.equal(hyblockReportRetrySlot(instant('06:10')), true);
  assert.equal(hyblockReportRetrySlot(instant('12:35')), true);
  assert.equal(hyblockReportRetrySlot(instant('12:40')), true);
  for (const time of ['05:05', '06:02', '06:04', '06:15', '12:32', '12:45', '13:05']) {
    assert.equal(hyblockReportRetrySlot(instant(time)), false, time);
  }
  assert.equal(hyblockReportRetrySlot(NaN), false);

  const dayStart = Date.parse('2026-12-26T00:00:00Z');
  for (let m = 0; m < 1440; m++) {
    const ms = dayStart + m * 60000;
    if (!hyblockReportRetrySlot(ms)) continue;
    assert.equal(hyblockArchiveSlot(ms), false);
    assert.equal(hyblockFlowWindow(ms), false);
    const s = slot(ms);
    const primary = slot(Date.parse(`2026-12-26T${s.clock === '09:00' ? '06:02' : '12:32'}:00Z`));
    assert.equal(s.publish, true);
    assert.equal(s.end, primary.end);
    assert.equal(s.clock, primary.clock);
  }
});
