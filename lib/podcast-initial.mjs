// Explicit owner-requested first publication. It fills only the pre-approval
// empty document; any later publish/unpublish revision permanently supersedes it.
const APPROVED_AT = Date.parse('2026-11-29T22:05:13.669Z');
export function initialPodcastForRow(row) {
  const revision = Date.parse(row?.updated_at);
  if (!row || row.episode || !Number.isFinite(revision) || revision >= APPROVED_AT) return null;
  return {
    id: 'b728461e-11a0-4c89-9636-e776d2d5abe1',
    title: 'Piyasadaki Fırsatları Görmeyi Engelleyen Zihinsel Filtreler',
    description: 'Piyasadaki fırsatları görmeyi engelleyen zihinsel filtreler üzerine.',
    audioUrl: 'https://archive.org/download/piyasadaki-firsatlari-gormeyi-engelleyen-zihinsel-filtreler/Piyasadaki_F%C4%B1rsatlar%C4%B1_G%C3%B6rmeyi_Engelleyen_Zihinsel_Filtreler.m4a',
    cadence: 'weekly', publishedAt: '2026-11-29T22:05:13.669Z', durationSeconds: 1406,
  };
}
