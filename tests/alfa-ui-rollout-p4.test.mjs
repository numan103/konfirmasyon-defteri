import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const html = read('../index.html');
const css = read('../assets/alfa-ui-v2-rollout.css');
const plans = read('../assets/edu-plans.mjs');

test('phase 4: rollout stylesheet is at least at the phase 4 revision', () => {
  const match = html.match(/\/assets\/alfa-ui-v2-rollout\.css\?v=(\d+)/);
  assert.ok(match && Number(match[1]) >= 4, 'rollout CSS is older than phase 4');
});

test('phase 4: every admin surface is scoped', () => {
  for (const page of ['edustudio', 'designer', 'chat-admin', 'analitik', 'erisim']) {
    assert.ok(css.includes(`body[data-page="${page}"]`), `phase 4 page ${page} has no rollout rule`);
  }
});

test('phase 4: admin shells and status surfaces are restyled', () => {
  const surfaces = ['.edu-author-head', '.edu-studio-shell', '.ds-overall', '.ds-body-panel', '#ca-wrap', '.ana-head', '.ana-note', '.acc-steps'];
  for (const surface of surfaces) {
    assert.ok(css.includes(surface), `phase 4 surface ${surface} is not covered`);
  }
  assert.match(css, /\.ana-note[\s\S]*background-image:\s*none/);
  assert.match(css, /\.acc-step[\s\S]*border-color:\s*var\(--alfa-line\)/);
});

test('phase 4: legacy purple is not reintroduced into the rollout layer', () => {
  assert.ok(!/linear-gradient|radial-gradient/i.test(css), 'rollout CSS uses a gradient');
  assert.ok(!/#7b78f5|#8b83ff|#a78bfa|#7065e9|#c084fc/i.test(css), 'rollout CSS has legacy purple');
});

test('phase 4: privacy and trust copy in admin dialogs stays intact', () => {
  assert.match(html, /Ziyaretler anonim ölçülür; ham IP adresi saklanmaz\./);
  assert.match(html, /Yazdıkların hesabına özel cihaz taslağı olarak korunur/);
  assert.match(html, /Site bölümleri ücretsiz kayıtla açılır\./);
  assert.ok(!html.includes('Referansla Erişim') && !html.includes('Referansla açılır'), 'referral gate copy stays removed');
  assert.match(plans, /Öğren\. Uygula\. Birlikte geliştir\./);
  assert.match(plans, /form göndermek veya işlem kimliği paylaşmak erişimi otomatik açmaz/);
});
