import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const workflow = fs.readFileSync(new URL('../.github/workflows/cron-jobs.yml', import.meta.url), 'utf8');

// 2026-12-18: scheduled runs failed because Cloudflare returned an empty 502
// for /api/ai?orderbook=1 and ?coinalyze=1. A single non-200 used to fail the
// whole job with no retry. Keep the retry guards in place.
test('cron-jobs retriyes transient endpoint failures before failing', () => {
  assert.match(workflow, /max_attempts=3/);
  assert.match(workflow, /while \[ "\$attempt" -le "\$max_attempts" \]/);
  assert.match(workflow, /429\|500\|502\|503\|504\|000/);
  assert.match(workflow, /attempt=\$\(\(attempt \+ 1\)\)/);
  assert.match(workflow, /HTTP \$code \(attempt \$attempt\/\$max_attempts\)/);
  assert.match(workflow, /\(empty response body\)/);
});

test('cron-jobs retriyes the OIDC token request too', () => {
  assert.match(workflow, /fetch_token\(\)/);
  assert.match(workflow, /TOKEN=\$\(fetch_token\) \|\| \{/);
  assert.match(workflow, /OIDC token attempt \$attempt\/\$max_attempts failed/);
  assert.match(workflow, /audience=\$\{OIDC_AUDIENCE\}/);
});

test('cron-jobs still covers all four scheduled endpoints', () => {
  for (const endpoint of ['cron=1', 'coinalyze=1', 'orderbook=1', 'mentorNews=1']) {
    assert.ok(workflow.includes(endpoint), `missing ${endpoint}`);
  }
  assert.match(workflow, /x-github-oidc-token: \$\{TOKEN\}/);
  assert.match(workflow, /id-token: write/);
});
