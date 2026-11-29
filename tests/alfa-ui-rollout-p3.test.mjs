import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const html = read('../index.html');
const chartsHtml = read('../alfa-charts.html');
const css = read('../assets/alfa-ui-v2-rollout.css');
const chartCss = read('../assets/alfa-charts.css');


test('phase 3: rollout stylesheet is bumped after the phase 2 edit', () => {
  assert.ok(html.includes('/assets/alfa-ui-v2-rollout.css?v=3'), 'rollout CSS is still at ?v=2');
  assert.ok(!html.includes('/assets/alfa-ui-v2-rollout.css?v=2'), 'stale rollout CSS link is still present');
});

test('phase 3: every personal-tool page is scoped', () => {
  const pages = ['portfoy', 'defter', 'butce', 'zaman', 'strateji', 'ayna', 'calc', 'apps', 'ek', 'sosyalmetre', 'uyap', 'alfa', 'alfatrading'];
  for (const page of pages) {
    assert.ok(css.includes(`body[data-page="${page}"]`), `phase 3 page ${page} has no rollout rule`);
  }
});

test('phase 3: personal surfaces are restyled', () => {
  const surfaces = ['.pf-entry-form', '.pf-preview', '.ay-tabs button.ay-on', '.ay-rhythm', '.strat-head', '.eg-list-panel', '.calc-page'];
  for (const surface of surfaces) {
    assert.ok(css.includes(surface), `phase 3 surface ${surface} is not covered`);
  }
  assert.match(css, /\.pf-entry-form[\s\S]*--pc-text:\s*var\(--alfa-accent\)/);
  assert.match(css, /\.pf-preview[\s\S]*background-image:\s*none/);
  assert.match(css, /\.ay-tabs button\.ay-on[\s\S]*background-image:\s*none/);
});

test('phase 3: legacy purple is not reintroduced into the rollout layer', () => {
  assert.ok(!/linear-gradient|radial-gradient/i.test(css), 'rollout CSS uses a gradient');
  assert.ok(!/#7b78f5|#8b83ff|#a78bfa|#c4b5fd|#a5b4fc|#304ee5/i.test(css), 'rollout CSS has legacy purple');
});

test('phase 3: chart palette stays independent of the site rollout', () => {
  assert.match(chartCss, /--accent:\s*#2962ff/);
  assert.match(chartCss, /--green:\s*#26a69a/);
  assert.match(chartCss, /--red:\s*#ef5350/);
  assert.ok(!chartsHtml.includes('alfa-ui-v2-rollout.css'), 'rollout CSS leaked into the chart engine');
  assert.ok(!chartsHtml.includes('alfa-ui-refactor.css'), 'pilot CSS leaked into the chart engine');
});

test('phase 3: rollout loads after the personal-tool stylesheets', () => {
  for (const sheet of ['/assets/my-portfolio.css', '/ayna/ayna-core.css']) {
    assert.ok(html.indexOf('/assets/alfa-ui-v2-rollout.css') > html.indexOf(sheet), `${sheet} must load before the rollout override`);
  }
  // The pilot intentionally keeps LONG/SHORT gradients; rollout must not flatten them globally.
  assert.match(read('../assets/alfa-ui-refactor.css'), /body\[data-page="defter"\][\s\S]*\.seg\s*button\.on-long\s*\{[^}]*linear-gradient/);
});
