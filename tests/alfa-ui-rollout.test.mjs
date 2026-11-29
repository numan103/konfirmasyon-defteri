import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const html = read('../index.html');
const css = read('../assets/alfa-ui-v2-rollout.css');

test('phase 1: rollout stylesheet is linked after the legacy inline layer and versioned', () => {
  const match = html.match(/\/assets\/alfa-ui-v2-rollout\.css\?v=(\d+)/);
  assert.ok(match && Number(match[1]) >= 1, 'rollout stylesheet link is missing or stale');
  const link = match[0];
  assert.ok(html.indexOf(link) > html.indexOf('.inf-locked-note'), 'rollout CSS must come after the large inline style block');
  assert.ok(html.indexOf(link) < html.indexOf('</head>'), 'rollout CSS must stay inside head');
});

test('phase 1: approved identity tokens are defined and legacy purple is absent', () => {
  for (const token of ['#101318', '#191E26', '#303640', '#B89A64', "'Inter'", "'IBM Plex Mono'"]) {
    assert.ok(css.includes(token), `rollout CSS is missing ${token}`);
  }
  assert.ok(!/linear-gradient|radial-gradient/i.test(css), 'rollout CSS still uses gradients');
  assert.ok(!/#7b78f5|#8b83ff|#a78bfa|#304ee5|#7c74ee|126,\s*114,\s*245/i.test(css), 'rollout CSS still has legacy purple');
});

test('phase 1: decorative glow is off while functional trading colours stay untouched', () => {
  assert.match(css, /body\[data-page\][\s\S]*--glow-a:\s*transparent/);
  assert.match(css, /body\[data-page\][\s\S]*--glow-b:\s*transparent/);
  assert.ok(!/--green\s*:|--red\s*:/.test(css), 'functional green/red tokens must not be redefined');
});

test('phase 1: every trading screen is covered by the rollout scope', () => {
  const pages = ['trading', 'data', 'strateji', 'strategies', 'review', 'karne', 'analiz', 'calc', 'indicators', 'onchain', 'calendar', 'pano'];
  assert.match(css, /body\[data-page\][\s\S]*--pc:\s*var\(--alfa-accent\)/);
  for (const page of pages) {
    assert.ok(css.includes(`body[data-page="${page}"]`), `phase 1 page ${page} has no rollout rule`);
  }
});

test('phase 1: numeric data uses the monospaced finance font', () => {
  assert.match(css, /\.data-kpis \.kpi \.k-val[\s\S]*var\(--alfa-mono\)/);
  assert.match(css, /\.rv-mkpi \.mk-val[\s\S]*var\(--alfa-mono\)/);
  assert.match(css, /\.ds-kpi \.k-val[\s\S]*var\(--alfa-mono\)/);
  assert.match(css, /font-variant-numeric:\s*tabular-nums/);
});
