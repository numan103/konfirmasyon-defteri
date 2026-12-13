import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeChartNews, clusterByX } from '../assets/alfa-chart-news.mjs';

const at = iso => Date.parse(iso);

test('chart news keeps only validated ★★★ events with Turkish titles', () => {
  const events = normalizeChartNews([
    { title: 'Core CPI m/m', titleTr: 'Çekirdek TÜFE (aylık)', country: 'USD', date: '2026-12-13T13:30:00Z', impact: 'High', forecast: '0.3%', previous: '0.2%' },
    { title: 'Core CPI m/m', titleTr: 'Çekirdek TÜFE (aylık)', country: 'USD', date: '2026-12-13T13:30:00Z', impact: 'high', forecast: '0.3%', previous: '0.2%' },
    { title: 'Minor PMI', country: 'EUR', date: '2026-12-13T09:00:00Z', impact: 'Medium', forecast: '', previous: '' },
    { title: 'No offset', country: 'USD', date: '2026-12-13T13:30:00', impact: 'High' },
    { title: '', country: 'USD', date: '2026-12-13T13:30:00Z', impact: 'High' },
    null,
  ]);
  assert.equal(events.length, 1, 'duplicates, non-high and ambiguous dates are dropped');
  assert.deepEqual(events[0], {
    title: 'Core CPI m/m', titleTr: 'Çekirdek TÜFE (aylık)', country: 'USD',
    at: at('2026-12-13T13:30:00Z'), forecast: '0.3%', previous: '0.2%',
  });
});

test('news bubbles cluster when their time-axis positions would overlap', () => {
  const e = title => ({ title, at: 0 });
  const clusters = clusterByX([
    { x: 100, event: e('a') }, { x: 118, event: e('b') }, { x: 300, event: e('c') },
  ]);
  assert.equal(clusters.length, 2);
  assert.equal(clusters[0].events.length, 2, 'close events share one bubble');
  assert.ok(Math.abs(clusters[0].anchorX - 109) < 1, 'cluster anchors between its events');
  assert.equal(clusters[1].events[0].title, 'c');
});
