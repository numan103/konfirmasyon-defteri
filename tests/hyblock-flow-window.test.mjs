import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hyblockFlowWindow, hyblockArchiveSlot } from '../lib/hyblock-flow-window.mjs';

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
