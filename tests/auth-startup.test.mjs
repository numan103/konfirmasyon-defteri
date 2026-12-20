import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const source = html.slice(html.indexOf('async function onAuthed(user)'), html.indexOf('function authError(err)'));

test('restored session dismisses login before a slow cloud request completes', () => {
  let gateOpen = true, landingOpen = true;
  const query = {
    select() { return this; },
    eq() { return this; },
    maybeSingle() { return new Promise(() => {}); },
  };
  const context = vm.createContext({
    AUTH: { client: { from: () => query } },
    hideGate() { gateOpen = false; },
    hideLanding() { landingOpen = false; },
  });
  vm.runInContext(source + '\nonAuthed({id:"synthetic-user"});', context);
  assert.equal(context.AUTH.user.id, 'synthetic-user');
  assert.equal(gateOpen, false);
  assert.equal(landingOpen, false);
});
