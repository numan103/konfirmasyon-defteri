import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

test('new-idea sender fails closed on missing review files before any network call', () => {
  const out=spawnSync(process.execPath,['scripts/altcoin-send-reviewed.mjs',
    '.qa-reports/nonexistent-scenario.json','.qa-reports/nonexistent-caption.txt',
    '.qa-reports/nonexistent-chart.png'],{cwd:new URL('..',import.meta.url),encoding:'utf8'});
  assert.notEqual(out.status,0);
  assert.match(out.stderr,/existing \.qa-reports artifacts/);
});
test('result sender refuses missing receipt before any network call', () => {
  const out=spawnSync(process.execPath,['scripts/altcoin-send-result-reviewed.mjs',
    '.qa-reports/nonexistent-receipt.json','.qa-reports/nonexistent-caption.txt',
    '.qa-reports/nonexistent-chart.png'],{cwd:new URL('..',import.meta.url),encoding:'utf8'});
  assert.notEqual(out.status,0);
  assert.match(out.stderr,/receipt\/caption\/image must be in \.qa-reports/);
});
