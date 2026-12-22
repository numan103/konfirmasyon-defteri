import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// A cache-busted module must be re-requested at every hop. Bumping only the
// top-level entry point leaves older browsers on a stale import graph, which
// is how both the anonymous quote fix and the Binance direct-quote fix could
// keep reaching the broken path.
const expected = {
  'index.html': { 'edu-plans.mjs': 20, 'site-guide.mjs': 17, 'site-features.mjs': 7, 'edu-feedback.js': 5, 'edu-application.mjs': 7, 'site-partners.mjs': 3,
    'education-crm.mjs': 6, 'my-portfolio.mjs': 6, 'content-workspace.css': 4, 'edu-simple.css': 7, 'chart-checklist-embed.mjs': 2,
    'mentorship-trades.mjs':17,'mentor-results-preview.mjs':13,'mentor-before-after.mjs':9,'mentor-before-after.css':4 },
  'assets/mentor-before-after.mjs':{'mentor-curve.mjs':10},
  'assets/mentor-results-preview.mjs':{'mentor-curve.mjs':10,'mentor-before-after.mjs':9},
  'assets/mentorship-trades.mjs':{'mentor-curve.mjs':10,'mentor-feed-model.mjs':6},
  'assets/mentor-curve.mjs':{'mentor-feed-model.mjs':6},
  'assets/edu-application.mjs': { 'edu-checkout.mjs': 6, 'edu-plans-model.mjs': 7 },
  'assets/edu-plans.mjs': { 'edu-plans-model.mjs': 7, 'edu-curriculum.mjs': 1 },
  'assets/edu-checkout.mjs': { 'edu-plans-model.mjs': 7 },
  'assets/education-crm.mjs': { 'education-crm-model.mjs': 4, 'edu-plans-model.mjs': 7 },
  'assets/education-crm-model.mjs': { 'edu-plans-model.mjs': 7 },
  'alfa-charts.html': { 'alfa-charts.css': 144, 'alfa-charts.mjs': 198, 'alfa-charts-mobile.css': 20,
    'alfa-chart-trade-tools.css': 3 },
  'assets/alfa-charts.mjs': {
    'alfa-chart-trade-tools.mjs': 6,
    'alfa-charts-data.mjs': 22,
    'alfa-drawings.mjs': 62,
    'alfa-chart-settings-store.mjs': 6,
    'alfa-alerts.mjs': 4,
    'alfa-cloud-alarms.mjs': 3,
    'alfa-drawings-model.mjs': 20,
    'alfa-charts-mobile.mjs': 1,
    'alfa-watchlist.mjs': 39,
    'alfa-chart-ui.mjs': 13,
    'alfa-indicators.mjs': 15,
    'alfa-session-boxes.mjs': 14,
    'alfa-right-panel.mjs': 11,
    'alfa-chart-news.mjs': 1,
    'alfa-chart-studies.mjs': 29,
    'alfa-mtf.mjs': 7,
    'alfa-replay-data.mjs': 6,
    'alfa-public-studies.mjs': 15,
    'alfa-multichart.mjs': 25,
    'alfa-multichart-sync.mjs': 6,
    'alfa-paper.mjs': 10,
    'alfa-research.mjs': 12,
    'alfa-research-model.mjs': 8
  },
  'assets/alfa-chart-trade-tools.mjs': { 'alfa-chart-trade-tools-model.mjs': 1, 'alfa-charts-data.mjs': 21, 'alfa-chart-ui.mjs': 13 },
  'assets/chart-checklist-embed.mjs': { 'alfa-charts-data.mjs': 21 },
  'assets/alfa-drawings.mjs': { 'alfa-object-tree.mjs': 5, 'alfa-chart-ui.mjs': 13, 'alfa-drawings-model.mjs': 20, 'alfa-drawings-render.mjs': 24, 'alfa-drawings-store.mjs': 11 },
  'assets/alfa-right-panel.mjs': { 'alfa-script-sandbox.mjs': 5 },
  'assets/alfa-drawings-render.mjs': { 'alfa-drawings-model.mjs': 20 },
  'assets/alfa-drawings-store.mjs': { 'alfa-drawings-model.mjs': 20, 'alfa-supabase-client.mjs': 1 },
  'assets/alfa-chart-settings-store.mjs': { 'alfa-drawings-model.mjs': 2, 'alfa-supabase-client.mjs': 1 },
  'assets/alfa-chart-news.mjs': { 'economic-news-model.mjs': 1 },
  'assets/alfa-chart-studies.mjs': { 'alfa-chart-ui.mjs': 13, 'alfa-session-boxes-model.mjs': 4 },
  'assets/alfa-object-tree.mjs': { 'alfa-chart-ui.mjs': 13 },
  'assets/alfa-session-boxes.mjs': { 'alfa-chart-ui.mjs': 13, 'alfa-session-boxes-model.mjs': 4 },
  'assets/alfa-cloud-conflict.mjs': { 'alfa-chart-ui.mjs': 13 },
  'assets/alfa-indicators.mjs': { 'alfa-pane-labels.mjs': 5, 'alfa-indicators-model.mjs': 5 },
  'assets/alfa-watchlist.mjs': {
    'alfa-charts-data.mjs': 22,
    'alfa-watchlist-model.mjs': 17,
    'alfa-chart-ui.mjs': 13
  },
  'assets/alfa-multichart.mjs': {
    'alfa-charts-data.mjs': 21,
    'alfa-watchlist-model.mjs': 17,
    'alfa-chart-ui.mjs': 13,
    'alfa-multichart-sync.mjs': 6
  },
  'assets/alfa-lab.mjs': { 'alfa-excursions.mjs': 6 },
  'assets/alfa-paper.mjs': { 'alfa-lab.mjs': 7 },
  'assets/alfa-research.mjs': {
    'alfa-research-model.mjs': 8,
    'alfa-research-sync.mjs': 10,
    'alfa-research-transport.mjs': 8
  },
  'assets/alfa-research-sync.mjs': { 'alfa-research-model.mjs': 8 },
  'assets/alfa-research-transport.mjs': { 'alfa-research-model.mjs': 8 },
  'assets/alfa-research-model.mjs': { 'alfa-charts-data.mjs': 21, 'alfa-drawings-model.mjs': 13 },
  'assets/alfa-watchlist-model.mjs': { 'alfa-charts-data.mjs': 21 },
  'assets/alfa-excursions.mjs': { 'alfa-charts-data.mjs': 21 },
  'assets/alfa-mtf.mjs': { 'alfa-charts-data.mjs': 21 },
  'assets/alfa-public-studies.mjs': { 'alfa-charts-data.mjs': 21, 'alfa-pane-labels.mjs': 5 },
  'assets/alfa-replay-data.mjs': { 'alfa-charts-data.mjs': 21 }
};

const stale = [
  'alfa-charts.mjs?v=193', 'alfa-right-panel.mjs?v=10', 'alfa-script-sandbox.mjs?v=4',
  'alfa-charts.mjs?v=192', 'alfa-right-panel.mjs?v=9', 'alfa-script-sandbox.mjs?v=3',
  'alfa-charts.mjs?v=191', 'alfa-drawings.mjs?v=58', 'alfa-drawings-store.mjs?v=10', 'alfa-chart-settings-store.mjs?v=5', 'alfa-research.mjs?v=11',
  'alfa-charts.css?v=127', 'alfa-charts.mjs?v=177', 'alfa-drawings.mjs?v=53', 'alfa-multichart.mjs?v=15', 'alfa-drawings-store.mjs?v=7', 'alfa-multichart-sync.mjs?v=5', 'alfa-multichart-sync.mjs?v=2',
  'alfa-charts.css?v=126', 'alfa-charts.mjs?v=176', 'alfa-drawings.mjs?v=52',
  'alfa-drawings-model.mjs?v=18', 'alfa-session-boxes.mjs?v=11', 'alfa-charts.mjs?v=175', 'alfa-charts.css?v=125', 'alfa-charts.mjs?v=174', 'alfa-chart-ui.mjs?v=11', 'alfa-indicators.mjs?v=14',
  'alfa-session-boxes.mjs?v=10', 'alfa-chart-studies.mjs?v=26', 'alfa-multichart.mjs?v=14', 'site-guide.mjs?v=12', 'site-guide.mjs?v=13', 'site-guide.css?v=6',
  'alfa-indicators-model.mjs?v=4', 'alfa-session-boxes-model.mjs?v=3',
  'alfa-charts.css?v=124', 'alfa-charts.mjs?v=173', 'alfa-multichart.mjs?v=13',
  'alfa-charts.css?v=123', 'alfa-charts.mjs?v=172', 'alfa-charts.mjs?v=171', 'alfa-drawings.mjs?v=51',
  'alfa-chart-ui.mjs?v=10', 'alfa-drawings-model.mjs?v=17', 'alfa-public-studies.mjs?v=14', 'alfa-indicators.mjs?v=13',
  'alfa-pane-labels.mjs?v=4', 'site-features.mjs?v=6', 'site-features.mjs?v=5', 'site-new.mjs?v=5', 'morning-checkin.mjs?v=6',
  'alfa-charts.css?v=122', 'alfa-charts.css?v=121', 'alfa-charts.css?v=120', 'alfa-charts.mjs?v=170', 'alfa-right-panel.mjs?v=8',
  'alfa-charts.css?v=119', 'alfa-charts.css?v=118', 'alfa-charts.mjs?v=169', 'alfa-watchlist.mjs?v=33',
  'alfa-charts.mjs?v=153', 'alfa-cloud-alarms.mjs?v=2',
  'alfa-charts.mjs?v=152',
  'alfa-charts.mjs?v=151', 'alfa-cloud-alarms.mjs?v=1',
  'alfa-charts.mjs?v=150',
  'alfa-charts.css?v=104', 'alfa-charts.mjs?v=149', 'alfa-alerts.mjs?v=3', 'alfa-drawings.mjs?v=38',
  'alfa-charts.css?v=103', 'alfa-charts.mjs?v=148', 'alfa-drawings.mjs?v=37', 'alfa-drawings-render.mjs?v=14',
  'alfa-charts.css?v=102', 'alfa-charts.mjs?v=147', 'alfa-drawings.mjs?v=36', 'alfa-drawings-model.mjs?v=11',
  'alfa-drawings-render.mjs?v=13', 'alfa-chart-ui.mjs?v=9',
  'alfa-charts.css?v=101', 'alfa-charts.mjs?v=146', 'alfa-drawings.mjs?v=35',
  'alfa-charts.css?v=100', 'alfa-charts.mjs?v=145', 'alfa-watchlist.mjs?v=25', 'alfa-chart-studies.mjs?v=21',
  'alfa-drawings.mjs?v=34', 'alfa-drawings-render.mjs?v=12', 'alfa-drawings-model.mjs?v=10',
  'alfa-charts.css?v=99', 'alfa-charts.mjs?v=144', 'alfa-drawings.mjs?v=33', 'alfa-drawings-render.mjs?v=11', 'alfa-watchlist.mjs?v=24', 'alfa-chart-ui.mjs?v=8', 'alfa-charts-data.mjs?v=20',
  'alfa-charts.mjs?v=143', 'alfa-charts.mjs?v=142',
  'alfa-charts.css?v=97', 'alfa-charts.mjs?v=141', 'alfa-drawings.mjs?v=31', 'alfa-watchlist.mjs?v=22', 'alfa-chart-ui.mjs?v=6',
  'alfa-charts.css?v=96', 'alfa-charts.mjs?v=140', 'alfa-drawings.mjs?v=30',
  'alfa-charts.css?v=95', 'alfa-charts.mjs?v=139', 'alfa-drawings.mjs?v=29',
  'alfa-charts.css?v=94', 'alfa-charts.mjs?v=138', 'alfa-charts-data.mjs?v=18',
  'alfa-charts.css?v=93', 'alfa-charts.css?v=92', 'alfa-charts.css?v=91',
  'alfa-charts-data.mjs?v=17', 'alfa-charts-data.mjs?v=16', 'alfa-charts-data.mjs?v=15', 'alfa-charts-mobile.css?v=16',
  'alfa-chart-trade-tools.mjs?v=2', 'chart-checklist-embed.mjs?v=1', 'alfa-watchlist-model.mjs?v=15', 'alfa-watchlist-model.mjs?v=14',
  'alfa-charts.mjs?v=137', 'alfa-charts.mjs?v=136', 'alfa-charts.mjs?v=135', 'alfa-charts.css?v=90',
  'alfa-drawings.mjs?v=28', 'alfa-drawings.mjs?v=27', 'alfa-watchlist.mjs?v=21', 'alfa-watchlist.mjs?v=20', 'alfa-multichart.mjs?v=11',
  'alfa-charts.mjs?v=131', 'alfa-charts.css?v=88', 'alfa-charts.css?v=89',
  'alfa-drawings.mjs?v=26', 'alfa-watchlist.mjs?v=19', 'alfa-multichart.mjs?v=10',
  'alfa-session-boxes.mjs?v=6',
  'alfa-charts.mjs?v=130', 'alfa-charts.mjs?v=129', 'alfa-charts.mjs?v=128', 'alfa-charts.mjs?v=127', 'alfa-charts.mjs?v=126', 'alfa-charts.mjs?v=125', 'alfa-charts.mjs?v=124', 'alfa-charts.mjs?v=123', 'alfa-charts.mjs?v=122', 'alfa-charts.mjs?v=121', 'alfa-charts.mjs?v=120', 'alfa-charts.mjs?v=119', 'alfa-charts.mjs?v=118', 'alfa-charts.mjs?v=117', 'alfa-charts.mjs?v=116', 'alfa-charts.mjs?v=115', 'alfa-charts.mjs?v=114', 'alfa-charts.mjs?v=113', 'alfa-charts.mjs?v=112', 'alfa-charts.mjs?v=111',
  'alfa-charts.css?v=87', 'alfa-charts.css?v=86', 'alfa-charts.css?v=85', 'alfa-charts.css?v=84', 'alfa-charts.css?v=83', 'alfa-charts.css?v=82', 'alfa-charts.css?v=81', 'alfa-charts.css?v=80', 'alfa-charts.css?v=79', 'alfa-charts.css?v=78', 'alfa-charts.css?v=77', 'alfa-charts.css?v=76', 'alfa-charts.css?v=75', 'alfa-charts.css?v=74', 'alfa-charts.css?v=73', 'alfa-charts.css?v=72', 'alfa-charts.css?v=71', 'alfa-charts.css?v=70', 'alfa-charts.css?v=69', 'alfa-charts.css?v=68',
  'alfa-charts-data.mjs?v=14', 'alfa-charts-data.mjs?v=13', 'alfa-charts-data.mjs?v=12',
  'alfa-drawings.mjs?v=25', 'alfa-drawings.mjs?v=24', 'alfa-drawings.mjs?v=23', 'alfa-drawings.mjs?v=22', 'alfa-drawings.mjs?v=21', 'alfa-drawings.mjs?v=20',
  'alfa-chart-studies.mjs?v=20', 'alfa-chart-studies.mjs?v=15', 'alfa-chart-studies.mjs?v=14',
  'alfa-watchlist.mjs?v=18', 'alfa-watchlist.mjs?v=17', 'alfa-watchlist.mjs?v=16', 'alfa-watchlist.mjs?v=15', 'alfa-watchlist.mjs?v=14', 'alfa-watchlist.mjs?v=13',
  'alfa-watchlist-model.mjs?v=12', 'alfa-watchlist-model.mjs?v=11', 'alfa-watchlist-model.mjs?v=10',
  'alfa-excursions.mjs?v=3', 'alfa-excursions.mjs?v=2',
  'alfa-lab.mjs?v=5', 'alfa-lab.mjs?v=4', 'alfa-lab.mjs?v=3',
  'alfa-paper.mjs?v=8', 'alfa-paper.mjs?v=7', 'alfa-paper.mjs?v=6',
  'alfa-mtf.mjs?v=4', 'alfa-mtf.mjs?v=3',
  'alfa-multichart.mjs?v=9', 'alfa-multichart.mjs?v=8',
  'alfa-public-studies.mjs?v=10', 'alfa-public-studies.mjs?v=9',
  'alfa-replay-data.mjs?v=3', 'alfa-replay-data.mjs?v=2',
  'alfa-research-model.mjs?v=3', 'alfa-research-model.mjs?v=2',
  'alfa-research.mjs?v=5', 'alfa-research.mjs?v=4',
  'alfa-research-sync.mjs?v=5', 'alfa-research-sync.mjs?v=4',
  'alfa-research-transport.mjs?v=3', 'alfa-research-transport.mjs?v=2',
  'alfa-right-panel.mjs?v=4', 'alfa-right-panel.mjs?v=3',
  'alfa-object-tree.mjs?v=2', 'alfa-object-tree.mjs?v=1'
];

test('anonymous quote modules are cache-busted at every import hop', () => {
  for (const [file, imports] of Object.entries(expected)) {
    const source = read(file);
    for (const [module, version] of Object.entries(imports)) {
      assert.ok(source.includes(`${module}?v=${version}`), `${file} must import ${module}?v=${version}`);
    }
  }
  const files = [...Object.keys(expected), 'assets/alfa-charts.mjs'];
  for (const file of [...new Set(files)]) {
    const source = read(file);
    for (const token of stale) assert.ok(!source.includes(token), `${file} still references stale ${token}`);
  }
});
