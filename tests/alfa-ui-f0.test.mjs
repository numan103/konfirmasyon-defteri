import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const html = read('../index.html');
const chartsHtml = read('../alfa-charts.html');
const checkinCss = read('../assets/morning-checkin.css');
const podcastCss = read('../assets/alfa-podcast.css');
const eduCss = read('../assets/edu-plans.css');
const qaRunner = read('../scripts/alfa-qa-run.ps1');

test('F0: desktop/tablet check-in is in document flow, not a floating overlay', () => {
  assert.match(checkinCss, /@media\s*\(min-width:\s*681px\)[\s\S]*#morning-checkin\s+\.mc-card\s*\{[^}]*position:\s*relative/);
  assert.match(checkinCss, /@media\s*\(min-width:\s*681px\)[\s\S]*#morning-checkin\s+\.mc-card\s*\{[^}]*top:\s*auto/);
  // Owner decision (2026-12-14): the morning card lives only on Alfa Charts,
  // never on the homepage.
  assert.match(chartsHtml, /\/assets\/morning-checkin\.css\?v=4/);
  assert.match(chartsHtml, /id="morning-checkin"[^>]*data-surface="charts"/);
  assert.ok(!html.includes('morning-checkin'), 'homepage must not mount the morning check-in');
});

test('F0: mobile portfolio KPIs keep two readable columns', () => {
  assert.match(html, /@media\s*\(max-width:\s*480px\)[\s\S]*?\.ap2-sum-row\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(html, /\.ap2-sum-sm-val\s*\{\s*font-size:\s*clamp\(15px,\s*4\.2vw,\s*18px\)/);
});

test('F0: portfolio fixture mock is registered in the nightly runner', () => {
  assert.ok(qaRunner.includes('alfa-ui-f0'), 'F0 browser suite must run in nightly QA');
});

test('F0: podcast panel has no purple gradient residue', () => {
  assert.ok(!podcastCss.includes('linear-gradient'), 'podcast still has a gradient background');
  assert.ok(!/126,\s*114,\s*245|#7c74ee|#8b83ff/i.test(podcastCss), 'podcast still has legacy purple');
  assert.match(podcastCss, /\.ap-podcast\{[^}]*background:\s*var\(--card/);
  assert.match(html, /\/assets\/alfa-podcast\.css\?v=3/);
});

test('F0: mobile edu poster is balanced and menu groups are tightened', () => {
  assert.match(eduCss, /max-height:\s*180px/);
  assert.match(html, /\.mnav-group\s*\{\s*padding:\s*10px 12px 4px/);
  assert.match(html, /\.nav-mobile-body\s*\{\s*padding:\s*8px 12px 18px/);
});
