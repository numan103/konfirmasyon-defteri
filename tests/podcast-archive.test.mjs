import test from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../assets/podcast-model.mjs';

const page = 'https://archive.org/details/piyasadaki-firsatlari-gormeyi-engelleyen-zihinsel-filtreler';
const file = 'Piyasadaki_Fırsatları_Görmeyi_Engelleyen_Zihinsel_Filtreler.m4a';
const fixture = { metadata: { title: 'Piyasadaki Fırsatları Görmeyi Engelleyen Zihinsel Filtreler' },
  files: [{ name: file, source: 'original', size: '17144814', length: '1406.13' }] };
test('Archive.org item page resolves to a direct encoded audio URL and title', async () => {
  assert.equal(typeof model.resolveAudioSource, 'function');
  const out = await model.resolveAudioSource(page, async url => {
    assert.equal(url, 'https://archive.org/metadata/' + page.split('/').at(-1));
    return { ok: true, json: async () => fixture };
  });
  assert.equal(out.audioUrl, 'https://archive.org/download/' + page.split('/').at(-1) + '/' + encodeURIComponent(file));
  assert.equal(out.title, fixture.metadata.title);
  assert.equal(out.durationSeconds, 1406);
  assert.ok(model.audioURL(out.audioUrl));
});
test('resolver rejects other pages, credentialed URLs and unsafe filenames without following arbitrary hosts', async () => {
  assert.equal(typeof model.resolveAudioSource, 'function');
  let calls = 0;
  for (const url of ['https://evil.example/details/item', 'https://archive.org.evil.test/details/item', 'https://user:pass@archive.org/details/item']) {
    await assert.rejects(() => model.resolveAudioSource(url, async () => { calls++; }));
  }
  assert.equal(calls, 0);
  await assert.rejects(() => model.resolveAudioSource(page, async () => ({ ok: true, json: async () => ({
    files: [{ name: '../unsafe.m4a', size: '100' }],
  }) })));
});
test('direct audio needs no metadata request; empty archive items and HTTP errors are reported', async () => {
  assert.equal(typeof model.resolveAudioSource, 'function');
  const direct = 'https://archive.org/download/item/audio.mp3';
  assert.equal((await model.resolveAudioSource(direct, () => { throw new Error('not called'); })).audioUrl, direct);
  for (const response of [{ ok: false }, { ok: true, json: async () => ({ files: [] }) }]) {
    await assert.rejects(() => model.resolveAudioSource(page, async () => response));
  }
});
