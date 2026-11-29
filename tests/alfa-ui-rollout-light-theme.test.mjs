import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../assets/alfa-ui-v2-rollout.css', import.meta.url), 'utf8');

test('light theme: rollout restores light tokens on the SPA shell', () => {
  assert.match(css, /html\[data-theme="light"\] body\[data-page\]/);
  assert.match(css, /html\[data-theme="light"\] body\[data-page\][\s\S]*--bg:\s*#f4f5fa/);
  assert.match(css, /html\[data-theme="light"\] body\[data-page\][\s\S]*--card:\s*#ffffff/);
  assert.match(css, /html\[data-theme="light"\] body\[data-page\][\s\S]*--border:\s*#e6e8f0/);
  assert.match(css, /html\[data-theme="light"\] body\[data-page\][\s\S]*--text:\s*#1a1d29/);
  assert.match(css, /html\[data-theme="light"\] body\[data-page\][\s\S]*background-image:\s*none/);
});

test('light theme: gold accent and functional colours stay unchanged', () => {
  assert.match(css, /html\[data-theme="light"\] body\[data-page\][\s\S]*--acc:\s*var\(--alfa-accent\)/);
  assert.match(css, /html\[data-theme="light"\] body\[data-page\][\s\S]*--pc:\s*var\(--alfa-accent\)/);
  assert.ok(!/html\[data-theme="light"\] body\[data-page\][\s\S]*#7b78f5/.test(css));
});
