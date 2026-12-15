import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const KEY = 'sb-fssrtlpjqbavzomynwmg-auth-token';

function fakeStore(initial = {}, quota = false) {
  const data = { ...initial };
  return Object.assign(data, {
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) {
      if (quota) throw new Error("Failed to execute 'setItem' on 'Storage': Setting the value exceeded the quota.");
      data[k] = String(v);
    },
    removeItem(k) { delete data[k]; },
  });
}

function loadStorage(local, session) {
  const context = vm.createContext({ window: { localStorage: local, sessionStorage: session } });
  vm.runInContext(html.slice(html.indexOf('const AUTH_STORAGE_KEY'), html.indexOf('const AUTH = {')), context);
  return vm.runInContext('authStorageWithSession()', context);
}

test('full localStorage falls back to session storage instead of throwing on sign-in', () => {
  const local = fakeStore({ [KEY]: 'stale-token' }, true);
  const session = fakeStore();
  const storage = loadStorage(local, session);
  assert.doesNotThrow(() => storage.setItem(KEY, 'fresh-token'));
  assert.equal(storage.getItem(KEY), 'fresh-token', 'fresh session wins over the stale local copy');
  assert.equal(session.getItem('alfa-auth-quota-fallback:v1'), '1');
  storage.removeItem(KEY);
  assert.equal(storage.getItem(KEY), null);
  assert.equal(session.getItem('alfa-auth-quota-fallback:v1'), null, 'sign-out clears the fallback marker');
});

test('writable localStorage keeps the normal path and sets no fallback marker', () => {
  const local = fakeStore();
  const session = fakeStore();
  const storage = loadStorage(local, session);
  storage.setItem(KEY, 'token-1');
  assert.equal(storage.getItem(KEY), 'token-1');
  assert.equal(local.getItem(KEY), 'token-1');
  assert.equal(session.getItem('alfa-auth-quota-fallback:v1'), null);
});

test('when both stores refuse writes the session still lives in memory for the page', () => {
  const storage = loadStorage(fakeStore({}, true), fakeStore({}, true));
  assert.doesNotThrow(() => storage.setItem(KEY, 'mem-token'));
  assert.equal(storage.getItem(KEY), 'mem-token');
  storage.removeItem(KEY);
  assert.equal(storage.getItem(KEY), null);
});
