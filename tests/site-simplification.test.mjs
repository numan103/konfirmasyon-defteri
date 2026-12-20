import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
test('primary desktop and phone navigation keep Charts and move secondary tools out', () => {
  const desktop = html.slice(html.indexOf('<div class="nav-links">'), html.indexOf('<div class="nav-contact"'));
  const mobile = html.slice(html.indexOf('<div class="nav-mobile-body">'), html.indexOf('<div class="mnav-contact">'));
  for (const nav of [desktop, mobile]) {
    assert.ok(!nav.includes('alfa-charts.html'), 'Charts moved from the primary navigation to the Ek hub');
    for (const page of ['butce', 'defter', 'review', 'pano', 'calc', 'zaman', 'strateji']) {
      assert.ok(!nav.includes('?page=' + page), page + ' is not a primary navigation item');
    }
    assert.ok(!nav.includes('?page=influencer'), 'Influencer left the primary navigation for the Ek hub');
  }
  const extras = html.slice(html.indexOf('function renderEk()'), html.indexOf('const INF_CHECK_KEY'));
  assert.ok(extras.includes("href: '/alfa-charts.html', title: 'Alfa Charts'"), 'Ek hub carries the Charts entry');
  for (const page of ['review', 'pano', 'zaman', 'strateji', 'butce', 'influencer']) assert.ok(extras.includes("page: '" + page + "'"));
  assert.ok(html.includes('id="page-butce"'), 'budget data/legacy route remains intact');
  assert.match(html, /ek: 'free'/, 'Extras is a navigable directory, not an admin-only gate for member tools');
});

test('chart calculator sizes units in quote currency without orders or contract guesses', async () => {
  const { calculateChartRisk } = await import('../assets/alfa-chart-trade-tools-model.mjs');
  const input = { balance: 10000, riskPercent: 1, entry: 60000, stop: 59000, side: 'long' };
  assert.deepEqual(calculateChartRisk(input), { risk: 100, distance: 1000, quantity: 0.1, notional: 6000 });
  assert.deepEqual(calculateChartRisk({ ...input, side: 'short', stop: 61000 }),
    { risk: 100, distance: 1000, quantity: 0.1, notional: 6000 });
  for (const patch of [{ entry: 0 }, { entry: Infinity }, { stop: 60000 }, { stop: 61000 },
    { riskPercent: 0 }, { riskPercent: 101 }, { balance: -1 }, { side: 'other' }]) {
    assert.throws(() => calculateChartRisk({ ...input, ...patch }));
  }
});
