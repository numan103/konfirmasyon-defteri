import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const builder = fs.readFileSync(path.join(root, 'scripts/build-staging-artifact.ps1'), 'utf8');

test('staging artifact rewrites the legacy production auth identity too', () => {
  assert.match(builder, /sb-zvnjslmptwmnuhftgqsr-auth-token/, 'legacy Supabase auth key must be rewritten');
  assert.ok(builder.includes("'https://zvnjslmptwmnuhftgqsr\\.supabase\\.co', $origin"), 'legacy Supabase URL must be rewritten to the staging origin');
  assert.match(builder, /'fssrtlpjqbavzomynwmg', 'alfa-charts-staging'[\s\S]*'zvnjslmptwmnuhftgqsr', 'alfa-charts-staging'/, 'project references must both be rewritten');
  const guard = builder.slice(builder.indexOf('$remaining = @()'));
  assert.match(guard, /zvnjslmptwmnuhftgqsr/, 'remaining-reference guard must include the legacy project');
});

test('staging auth function stays synthetic and denies real login', () => {
  const auth = fs.readFileSync(path.join(root, 'scripts/staging-auth-function.js'), 'utf8');
  assert.match(auth, /401/);
  assert.match(auth, /Invalid JWT/);
});
