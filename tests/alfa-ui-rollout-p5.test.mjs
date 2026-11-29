import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const html = read('../index.html');
const css = read('../assets/alfa-ui-v2-rollout.css');
const standaloneFiles = ['index-local.html', 'kullanim.html', 'kvkk.html', 'gizlilik.html', 'portfoy-kurtarma.html'];
const standalone = Object.fromEntries(standaloneFiles.map(file => [file, read('../' + file)]));

test('phase 5: rollout stylesheet is at least at the phase 5 revision', () => {
  const match = html.match(/\/assets\/alfa-ui-v2-rollout\.css\?v=(\d+)/);
  assert.ok(match && Number(match[1]) >= 5, 'rollout CSS is older than phase 5');
});

test('phase 5: home and landing are scoped', () => {
  assert.ok(css.includes('body[data-page="home"]'), 'home page has no rollout rule');
  assert.ok(css.includes('#landing'), 'landing overlay has no rollout rule');
  assert.match(css, /#landing[\s\S]*--lp-accent:\s*var\(--alfa-accent\)/);
  assert.match(css, /#landing[\s\S]*\.lp-hero-band[\s\S]*background-image:\s*none/);
  assert.match(css, /#landing[\s\S]*\.lp-signal-board[\s\S]*background-image:\s*none/);
});

test('phase 5: standalone surfaces load the shared rollout layer', () => {
  for (const [file, source] of Object.entries(standalone)) {
    assert.ok(source.includes('/assets/alfa-ui-v2-rollout.css?v=5'), `${file} does not load the phase 5 rollout CSS`);
    assert.match(source, /<body[^>]*class="[^"]*alfa-standalone/, `${file} has no stable standalone rollout scope`);
  }
  assert.ok(css.includes('body.alfa-standalone'), 'shared CSS has no standalone scope');
  assert.match(css, /body\.alfa-standalone [\s\S]*\.card[\s\S]*background:\s*var\(--alfa-panel\)/);
  assert.match(css, /body\.alfa-standalone a[\s\S]*color:\s*var\(--alfa-accent\)/);
});

test('phase 5: standalone light theme is explicit and readable', () => {
  assert.match(css, /@media\s*\(prefers-color-scheme:\s*light\)[\s\S]*body\.alfa-standalone/);
  assert.match(css, /prefers-color-scheme:\s*light[\s\S]*--bg:\s*#F5F3EE/);
});

test('phase 5: legacy purple is not reintroduced into the rollout layer', () => {
  assert.ok(!/linear-gradient|radial-gradient/i.test(css), 'rollout CSS uses a gradient');
  assert.ok(!/#7b78f5|#9b93ff|#a89aff|#5b56e8|#a9baff/i.test(css), 'rollout CSS has legacy purple');
});

test('phase 5: trust, privacy and no-write copy stays intact', () => {
  assert.match(standalone['gizlilik.html'], /Ham IP adresiniz kaydedilmez\./);
  assert.match(standalone['portfoy-kurtarma.html'], /Sunucuya veri göndermez, kayıtları silmez veya değiştirmez\./);
  assert.match(html, /Değerlendirme erişimi, fonlanma veya ödeme garantisi değildir/);
});

test('phase 5: chart engine stays outside the site rollout', () => {
  const charts = read('../alfa-charts.html');
  assert.ok(!charts.includes('alfa-ui-v2-rollout.css'), 'rollout CSS leaked into the chart engine');
  assert.ok(!charts.includes('alfa-standalone'), 'chart engine was given a standalone scope');
});
