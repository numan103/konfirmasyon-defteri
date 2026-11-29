import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const html = read('../index.html');
const css = read('../assets/alfa-ui-v2-rollout.css');
const plans = read('../assets/edu-plans.mjs');
const model = read('../assets/edu-plans-model.mjs');
const partners = read('../assets/site-partners.mjs');

test('phase 2: rollout stylesheet is bumped after the phase 1 edit', () => {
  assert.ok(html.includes('/assets/alfa-ui-v2-rollout.css?v=2'), 'rollout CSS is still at ?v=1');
  assert.ok(!html.includes('/assets/alfa-ui-v2-rollout.css?v=1'), 'stale rollout CSS link is still present');
});

test('phase 2: every education, content and community page is scoped', () => {
  const pages = ['egitim', 'news', 'influencer', 'mentoring', 'eduplans', 'basvuru'];
  for (const page of pages) {
    assert.ok(css.includes(`body[data-page="${page}"]`), `phase 2 page ${page} has no rollout rule`);
  }
});

test('phase 2: shared education/content/community surfaces are restyled', () => {
  const surfaces = [
    '.eg-brand-name',
    '.edu-hero',
    '.edu-card',
    '.inf-card',
    '.inf-plan-price',
    '.mag-btn',
    '#mag-preview-exit',
    '.bas-hero',
    '.cum-pnl-val',
  ];
  for (const surface of surfaces) {
    assert.ok(css.includes(surface), `phase 2 surface ${surface} is not covered`);
  }
  assert.match(css, /#mag-preview-exit[\s\S]*background:\s*var\(--alfa-accent\)[^\n]*!important/);
});

test('phase 2: legacy purple is not reintroduced into the rollout layer', () => {
  assert.ok(!/linear-gradient|radial-gradient/i.test(css), 'rollout CSS uses a gradient');
  assert.ok(!/#7b78f5|#8b83ff|#a78bfa|#f472b6|#e879f9|#6d6ae6|#c084fc/i.test(css), 'rollout CSS has legacy purple');
});

test('phase 2: protected prices, disclosure and poster copy stay intact', () => {
  for (const price of [50, 99, 250]) {
    assert.ok(model.includes(`usd: ${price}`), `education price $${price} changed`);
  }
  assert.match(plans, /Sadece izleme\. Uygulamaya geç\./);
  assert.match(plans, /edu-apply-poster\.webp/);
  assert.match(plans, /Referanslı satın alımlardan komisyon kazanabiliriz\./);
});

test('phase 2: referral links and influencer trust copy are unchanged', () => {
  assert.match(partners, /okx\.com\/join\/CRYPTOAHMET/);
  assert.match(partners, /partner\.bybit\.com\/b\/cryptoahmet/);
  assert.match(partners, /breakoutprop\.com/);
  assert.match(html, /Hedefimiz organik gelişim/);
  assert.match(html, /Değerlendirme erişimi, fonlanma veya ödeme garantisi değildir/);
});
