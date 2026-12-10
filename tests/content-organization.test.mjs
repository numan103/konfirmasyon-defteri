import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sanitizePurchase } from '../lib/education-crm.mjs';
import { projectChannels } from '../lib/edu-access.mjs';
const html = fs.readFileSync('index.html', 'utf8');
test('Extras requires owner identity, not a generic admin flag', () => {
  assert.match(html, /if \(page === 'ek'\) return siteIsOwner\(\)/);
  assert.match(html, /if \(p === 'ek'\) ok = siteIsOwner\(\)/);
});
test('personal portfolio tab stays available next to the shared portfolio', () => {
  const source = fs.readFileSync('assets/my-portfolio.mjs', 'utf8');
  assert.match(source, /const mine = which === 'mine';/);
  assert.match(html, /my-portfolio\.mjs\?v=7/);
  assert.match(html, /content-workspace\.css\?v=4/);
});
test('Propr purchase is a distinct manually reviewed route', () => {
  const result = sanitizePurchase({ plan: 'video', route: 'propr', name: 'Fixture',
    consent: true, acknowledgePending: true, breakoutEmail: 'fixture@example.test',
    accountId: 'PROP-123', orderId: 'ORDER-123', accountType: 'custom',
    accountDescription: '10K Propr', firstPurchaseClaim: true },
  { id: 'synthetic-user', email: 'fixture@example.test' });
  assert.equal(result.evidence.kind, 'propr');
  assert.equal(result.evidence.partnerCode, 'traderahmet');
  assert.equal(result.evidence.verified, false);
});
test('foundation subjects are free while advanced paid content stays locked', () => {
  const base = { traders: { alfa: { sections: {
    teknik: [{ videos: [{ access: 'paid', url: 'https://example.test/free' }] }],
    advanced: [{ videos: [{ access: 'paid', url: 'https://example.test/private' }] }],
  } } } };
  const result = projectChannels(base, { user: null, privileged: false, plans: new Set() });
  assert.equal(result.traders.alfa.sections.teknik[0].videos[0].locked, false);
  assert.equal(result.traders.alfa.sections.advanced[0].videos[0].locked, true);
  assert.equal(base.traders.alfa.sections.teknik[0].videos[0].access, 'paid');
});
