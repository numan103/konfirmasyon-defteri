import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as model from '../assets/edu-plans-model.mjs';
import { featureAccess } from '../api/access.mjs';
import influencerContent from '../lib/influencer-content.mjs';
import { sanitizePurchase, sanitizeAdminRecord } from '../lib/education-crm.mjs';
import { allowance } from '../assets/education-crm-model.mjs';

test('new education catalogue has only the two approved offers and calendar cadence', () => {
  assert.ok(Array.isArray(model.EDU_OFFERS));
  assert.deepEqual(model.EDU_OFFERS.map(p => [p.id, p.usd, p.minimumAccount]), [
    ['mentorship', 100, 25000], ['coaching', 350, 50000],
  ]);
  const coaching = model.EDU_OFFERS[1];
  assert.deepEqual(coaching.privateSchedule, { perWeek: 2, months: 3 });
  assert.equal(coaching.privateLessons, null, 'do not invent a fixed lesson total for three calendar months');
  assert.equal(model.EDU_PLANS.find(p => p.id === 'personal').usd, 250, 'legacy purchases retain their own contract');
});
test('every authenticated new or premium member gets Charts without admin escalation', () => {
  for (const user of [
    { id: 'new-member', email: 'new@example.test' },
    { id: 'premium-member', email: 'premium@example.test', app_metadata: { tier: 'ref' } },
  ]) {
    const result = featureAccess(user);
    assert.equal(result.features.alfacharts, true);
    assert.equal(Object.hasOwn(result, 'admin'), false);
  }
  assert.equal(featureAccess(null).features.alfacharts, false);
});
test('Influencer is owner-only while Charts is available to any signed-in member', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const start = html.indexOf('function siteCanOpen(');
  const source = html.slice(start, html.indexOf('\n}', start) + 2);
  const ctx = vm.createContext({ AUTH: { user: { id: 'fixture' } }, SITE: { features: {} },
    siteIsOwner: () => false, siteIsAdmin: () => false, sitePageTier: () => 'free',
    refUnlocked: () => false });
  vm.runInContext(source, ctx);
  assert.equal(ctx.siteCanOpen('influencer'), false);
  assert.equal(ctx.siteCanOpen('alfacharts'), true);
  ctx.siteIsOwner = () => true;
  assert.equal(ctx.siteCanOpen('influencer'), true);
});
test('another admin cannot read Influencer library through its API', async () => {
  const saved = globalThis.fetch, calls = [];
  globalThis.fetch = async input => {
    calls.push(String(input));
    if (String(input).includes('/auth/v1/user')) return Response.json({ id: 'other-admin', email: 'fjortrades@gmail.com' });
    throw new Error('Private database must not be read');
  };
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  try {
    await influencerContent({ method: 'GET', query: {}, headers: { authorization: 'Bearer synthetic-only' } }, res);
    assert.equal(res.code, 403);
    assert.equal(calls.length, 1);
  } finally { globalThis.fetch = saved; }
});
test('new coaching contract survives purchase and approval without a fictional session total', () => {
  const record = sanitizePurchase({ plan: 'coaching', route: 'cash', consent: true,
    acknowledgePending: true, txid: 'a'.repeat(64) }, { id: 'fixture', email: 'fixture@example.test' });
  assert.equal(record.evidence.expectedAmount, 350);
  assert.deepEqual(record.privateSchedule, { perWeek: 2, months: 3 });
  const approved = sanitizeAdminRecord({ ...record, contact: record.contact, stage: 'verified',
    confirmPurchase: true, verification: 'Synthetic payment checked', privateUsed: 2 },
  record, { id: 'fixture-owner' });
  assert.equal(approved.privateAllowance, null);
  assert.deepEqual(allowance(approved).schedule, { perWeek: 2, months: 3 });
});
test('Propr needs a coded purchase, whereas Breakout retains its first-purchase requirement', () => {
  const user = { id: 'fixture', email: 'fixture@example.test' };
  const body = { plan: 'mentorship', route: 'propr', consent: true, acknowledgePending: true,
    partnerPurchaseClaim: true, breakoutEmail: user.email, accountId: 'PROP-25K', orderId: 'ORDER-25K',
    accountDescription: '25K Propr', accountType: 'custom' };
  const propr = sanitizePurchase(body, user);
  assert.equal(propr.evidence.partnerCode, 'traderahmet');
  assert.equal(propr.evidence.partnerPurchaseClaim, true);
  assert.equal(propr.evidence.firstPurchaseClaim, false);
  assert.equal(propr.evidence.requestedAccountSize, '25K');
  assert.throws(() => sanitizePurchase({ ...body, route: 'breakout' }, user), /first_purchase_claim_required/);
});
