import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const html = read('../index.html');
const css = read('../assets/alfa-ui-refactor.css');
const podcastCss = read('../assets/alfa-podcast.css');
const podcastJs = read('../assets/alfa-podcast.mjs');
const checkinCss = read('../assets/morning-checkin.css');
const checkinJs = read('../assets/morning-checkin.mjs');
const eduCss = read('../assets/edu-plans.css');
const partnerCss = read('../assets/site-partners.css');

test('common nav keeps brand geometry, removes decorative emoji, groups admin tools and compacts account controls', () => {
  assert.match(html, /<svg class="alfa-icon" viewBox="0 0 24 24"/);
  assert.match(html, /class="nav-drop nav-admin-menu" id="nav-admin-menu"/);
  assert.match(html, /id="nav-account-slot"/);
  assert.match(html, /id="nav-mobile-account"/);
  assert.match(html, /syncNavCurrent\(\)/);
  assert.match(html, /syncNavControls\(\)/);
  assert.match(html, /data-mnav="(?!butce)[^"]+"[^>]*aria-current="page"/);
  assert.doesNotMatch(html, /data-mnav="butce"[^>]*aria-current="page"/);
  assert.match(html, /\.nav-links\s*>\s*\.nav-link,\s*\.nav-links\s*>\s*\.nav-drop\s*>\s*\.drop-btn\s*\{\s*white-space:\s*nowrap/);
  assert.match(html, /#chat-btn\s*\{[^}]*background:\s*var\(--alfa-gold\)/);
  assert.match(html, /\.logo-mark\s*\{[^}]*box-shadow:\s*none/);
  assert.match(html, /@media \(max-width: 680px\)[\s\S]*#nav-mobile-account\s*\{[^}]*display:\s*flex/);
});

test('full podcast title, compact check-in and protected trading brand are wired', () => {
  assert.ok(podcastCss.split(/\r?\n/).some(line => /^\.ap-title\{/.test(line) && /white-space:\s*normal/.test(line) && !/ellipsis/.test(line)));
  assert.match(podcastJs, /\$\('\.ap-title'\)\.textContent\s*=\s*cleanTitle/);
  assert.match(checkinCss, /#morning-checkin\.mc-collapsed\s+#mc-form/);
  assert.match(checkinJs, /mc-compact-toggle/);
  assert.match(checkinJs, /mc-collapsed/);
  assert.match(css, /body\[data-page="defter"\]\s*\.seg\s*button\.on-long\s*\{[^}]*linear-gradient/);
  assert.match(css, /#score-donut\s*\{[^}]*width:\s*(?:clamp\(|132px)/);
  assert.match(css, /@media \(max-width: 680px\)[\s\S]*#score-donut\s*\{[^}]*width:\s*(?:clamp\(|104px)/);
});

test('Alfa Edu and partner surfaces keep protected copy while becoming compact', () => {
  assert.match(eduCss, /\.eduplans-hero\s*\{[^}]*padding:\s*(?:18px|clamp\()/);
  assert.match(eduCss, /@media \(max-width: 680px\)[\s\S]*\.eduplans-hero\s*\{[^}]*padding:\s*(?:14px|clamp\()/);
  assert.match(eduCss, /\.eduplans\s*\{[^}]*display:\s*block/);
  assert.doesNotMatch(eduCss, /\.eduplans-grid\s*\{[^}]*order:\s*-1/, 'visual order follows headings and conditions in the DOM');
  assert.match(html, /\/assets\/edu-plans\.css\?v=11/);
  assert.match(html, /\/assets\/site-partners\.css\?v=4/);
  assert.match(partnerCss, /\.edu-partner-logo\s*\{[^}]*flex-basis:\s*(?:clamp\(|104px)/);
  assert.match(partnerCss, /@media \(max-width: 680px\)[\s\S]*\.edu-partner-logo\s*\{[^}]*flex-basis:\s*(?:clamp\(|92px)/);
});

test('portfolio read-only fixture stays synthetic and purple form accents are removed', () => {
  const fixture = JSON.parse(read('browser/fixtures/portfolio-recovered.snapshot.json'));
  assert.equal(fixture.account, 'DEMO · Sentetik');
  assert.equal(fixture.positions.length, 3);
  assert.ok(fixture.positions.every(p => Number.isFinite(p.price) && Number.isFinite(p.qty)));
  assert.match(css, /body\[data-page="portfoy"\]\s+input::placeholder,\s*body\[data-page="portfoy"\]\s+textarea::placeholder\s*\{[^}]*color:\s*#8B93A7/);
});
