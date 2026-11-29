import test from 'node:test';
import assert from 'node:assert/strict';
import * as freshness from '../assets/content-freshness.mjs';
const published = '2026-11-29T22:05:13.669Z';
const start = Date.parse(published);
test('content is new for exactly 48 hours from publication, including the millisecond boundary', () => {
  assert.equal(freshness.CONTENT_NEW_MS, 48 * 60 * 60 * 1000);
  assert.equal(freshness.contentIsNew(published, start), true);
  assert.equal(freshness.contentIsNew(published, start + 48 * 3600000 - 1), true);
  assert.equal(freshness.contentIsNew(published, start + 48 * 3600000), false);
});
test('future, absent and invalid publication times do not get a badge', () => {
  for (const value of [null, undefined, '', 'bad', '2030-01-01T00:00:00Z']) {
    assert.equal(freshness.contentIsNew(value, start), false);
  }
});
test('reload and re-render do not restart the clock; time zones represent the same instant', () => {
  assert.equal(freshness.contentIsNew(published, start + 49 * 3600000), false);
  assert.equal(freshness.contentIsNew('2026-11-30T01:05:13.669+03:00', start + 47 * 3600000), true);
});
