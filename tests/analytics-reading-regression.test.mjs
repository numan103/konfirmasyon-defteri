import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeSessions } from '../api/analytics.mjs';
import * as analytics from '../api/analytics.mjs';

const now = Date.parse('2026-12-01T12:00:00Z');
function visit(id, pages, mag, member) {
  return { id: 'visit_session_' + id, updated_at: new Date(now).toISOString(),
    data: { sid: 'session_' + id, vid: 'visitor_' + id, activeMs: 20000, pages, mag, member } };
}
test('home preview, cover and contents do not count as magazine reading', () => {
  const result = summarizeSessions([
    visit('preview', { home: { v: 1, ms: 20000 } }, { opens: 1, pages: { cover: { v: 1, ms: 20000 } } }),
    visit('coveronly', { news: { v: 1, ms: 20000 } }, { opens: 1, pages: { cover: { v: 1, ms: 10000 }, toc: { v: 1, ms: 10000 } } }),
  ], { now });
  assert.equal(result.magazine.readers, 0);
  assert.equal(result.magazine.readRate, 0);
});
test('real magazine content counts, named test accounts do not enter any totals', () => {
  const content = { opens: 1, pages: { macro: { v: 1, ms: 15000 } } };
  const result = summarizeSessions([
    visit('reader01', { news: { v: 1, ms: 20000 } }, content),
    visit('testuser', { news: { v: 1, ms: 20000 } }, content, { id: 'test-user' }),
  ], { now, emailMap: { 'test-user': { email: 'DENEME1234@gmail.com' } } });
  assert.equal(result.totals.sessions, 1);
  assert.equal(result.magazine.readers, 1);
});
test('test identities do not inflate premium conversion counters either', () => {
  assert.equal(typeof analytics.summarizeAccessRows, 'function');
  const result = analytics.summarizeAccessRows([
    { user_id: 'reader', status: 'verified' },
    { user_id: 'test-user', status: 'verified' },
  ], { 'test-user': { email: 'deneme123@gmail.com' } });
  assert.deepEqual(result, { verified: 1, pending: 0, total: 1 });
});
