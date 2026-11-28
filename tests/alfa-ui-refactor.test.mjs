import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('the shared refactor design system is scoped to the four pilot pages', () => {
  const cssPath = path.join(root, 'assets', 'alfa-ui-refactor.css');
  assert.ok(fs.existsSync(cssPath), 'shared pilot stylesheet must exist');
  const css = fs.readFileSync(cssPath, 'utf8');
  for (const token of ['#101318', '#191E26', '#303640', '#B89A64', "'Inter'", "'IBM Plex Mono'"]) {
    assert.ok(css.includes(token), `design token ${token} must be declared`);
  }
  assert.match(html, /alfa-ui-refactor\.css\?v=\d+/, 'stylesheet must be linked with a cache version');
  assert.match(html, /family=IBM\+Plex\+Mono/, 'IBM Plex Mono must be loaded for financial data');
  const scoped = [...css.matchAll(/body\[data-page="([a-z]+)"\]/g)].map(m => m[1]);
  assert.deepEqual([...new Set(scoped)].sort(), ['defter', 'eduplans', 'home', 'portfoy'],
    'only home, portfolio, check list and Alfa Edu get the pilot design');
  assert.match(css, /background-image:\s*none/, 'pilot pages must drop decorative gradients');
  for (const selector of [
    'body[data-page="home"] #morning-checkin .mc-card',
    '.eg-brand-name',
    '.hg-fill',
    '.ap2-form-preview',
    '.new-corner',
  ]) {
    assert.ok(css.includes(selector), `pilot override for ${selector} must flatten decorative gradients`);
  }
  assert.match(css, /font-variant-numeric:\s*tabular-nums/, 'financial numbers must use aligned digits');
  assert.match(css, /\.alfa-icon/, 'pilot icons use the Lucide-style icon class');
  const icons = (html.match(/class="alfa-icon"/g) || []).length;
  assert.ok(icons >= 4, 'pilot headings must carry Lucide icons instead of decorative emoji');
});
