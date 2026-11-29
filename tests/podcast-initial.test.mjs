import test from 'node:test';
import assert from 'node:assert/strict';
import * as initial from '../lib/podcast-initial.mjs';

test('requested first episode is used only for an existing empty document older than approval', () => {
  const row = { episode: null, updated_at: '2026-11-28T00:00:00Z' };
  assert.equal(initial.initialPodcastForRow(row)?.title, 'Piyasadaki Fırsatları Görmeyi Engelleyen Zihinsel Filtreler');
  assert.match(initial.initialPodcastForRow(row).audioUrl, /^https:\/\/archive\.org\/download\/.*\.m4a$/);
});
test('later unpublish, missing storage, invalid revision and existing publications never trigger initial content', () => {
  for (const row of [null, {}, { updated_at: 'bad' },
    { episode: null, updated_at: '2026-11-30T00:00:00Z' },
    { episode: { title: 'Another episode' }, updated_at: '2026-11-28T00:00:00Z' }]) {
    assert.equal(initial.initialPodcastForRow(row), null);
  }
});
