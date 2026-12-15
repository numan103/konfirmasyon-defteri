import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { memberPurchaseId, sealRecord } from '../lib/education-crm.mjs';
import { hasFundedAccess, isFundedRecord, fundedAccountUsd } from '../lib/edu-access.mjs';
import { sealChannels } from '../lib/edu-channel-storage.mjs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const api = fs.readFileSync(new URL('../api/edu-shared.mjs', import.meta.url), 'utf8');
const accessLib = fs.readFileSync(new URL('../lib/edu-access.mjs', import.meta.url), 'utf8');

function channels() {
  return {
    traders: {
      t1: {
        id: 't1', name: 'Trader Ahmet', sections: {
          s1: [{
            id: 'topic', title: 'Konu', videos: [
              { id: 'old', title: 'Eski ders', url: 'https://youtu.be/old', type: 'video' },
              { id: 'live', title: 'Canlı ders', url: 'https://youtu.be/live-secret', type: 'video', access: 'paid', plans: ['live'] },
              { id: 'video', title: 'Video paketi dersi', url: 'https://youtu.be/video-secret', type: 'video', access: 'paid', plans: ['video'] },
            ],
          }],
        },
      },
    },
    order: ['t1'],
  };
}

function response() {
  return {
    code: 200, body: null, headers: {},
    setHeader(k, v) { this.headers[String(k).toLowerCase()] = v; },
    status(c) { this.code = c; return this; },
    json(v) { this.body = v; return this; },
    end() { return this; },
  };
}

async function channelGet(options = {}) {
  const { user = null, tierRows = [], crmRows = [], data = channels(), channelSecret = 'unit-edu-secret' } = options;
  const original = globalThis.fetch;
  process.env.EDU_CRM_SECRET = 'unit-edu-secret';
  process.env.EDU_CHANNEL_SECRET = channelSecret;
  process.env.SUPABASE_SERVICE_ROLE = 'unit-service-role';
  process.env.SITE_ADMIN_EMAILS = 'admin@test.dev';
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/auth/v1/user')) {
      return user ? Response.json(user) : new Response('{}', { status: 401 });
    }
    if (u.includes('/rest/v1/site_access')) return Response.json(tierRows);
    if (u.includes('id=like.educrm_')) return Response.json(crmRows);
    if (u.includes('/rest/v1/edu_shared')) return Response.json([{ id: 'channels', data }]);
    throw new Error('Beklenmeyen istek: ' + u);
  };
  try {
    const mod = await import('../api/edu-shared.mjs?edu-access=' + Math.random());
    const res = response();
    await mod.default({
      method: 'GET', query: { kind: 'channel' },
      headers: user ? { authorization: 'Bearer unit-token' } : {},
    }, res);
    return res;
  } finally {
    globalThis.fetch = original;
  }
}

function videos(res) {
  return res.body.data.traders.t1.sections.s1[0].videos;
}

function lockedHelper() {
  const match = html.match(/function chItemLocked\(v\)[^\n]*/);
  assert.ok(match, 'chItemLocked bulunamadı');
  const ctx = {};
  vm.runInNewContext(match[0] + '\nthis.chItemLocked = chItemLocked;', ctx);
  return ctx.chItemLocked;
}

function verifiedRecord(userId, plan) {
  const id = memberPurchaseId(userId, plan, 'cash');
  return { id, data: sealRecord(id, { memberId: userId, plan, stage: 'verified' }) };
}

test('Edu sayfası herkese açık; ücretli içerik kilidi istemcide değil sunucuda kurulur', () => {
  assert.match(html, /egitim: 'free'/);
  assert.match(html, /id="ch-in-access"/);
  assert.match(html, /id="ch-plan-opts"/);
  assert.match(html, /function chItemLocked\(v\)/);
  assert.match(html, /className = 'ch-lock'/);
  assert.ok(api.includes('projectChannels(base, { privileged, plans, user })'));
  assert.ok(accessLib.includes("v.url = ''; v.body = ''; v.photos = []; v.vids = [];"));
  assert.ok(api.includes("res.setHeader('Cache-Control', 'private, no-store')"));
  assert.ok(api.includes('if (!await requireEduWriter(req, res, true)) return;'), 'legacy/feature yazımları admin JWT ile korunmalı');
  assert.ok(api.includes('if (!await requireEduWriter(req, res)) return;'), 'shortlink yazımı oturum gerektirmeli');
  const progressDispatch = api.indexOf("req.query?.kind === 'progress'");
  const adminGate = api.indexOf('if (!await requireEduWriter(req, res, true)) return;', progressDispatch + 1);
  assert.ok(progressDispatch > -1 && adminGate > progressDispatch, 'progress dispatch admin gate önünde olmalı');
  assert.ok(accessLib.includes('v.locked = false; return;'), 'sunucu erişilebilir ücretli öğeyi açıkça unlocked bildirmeli');
});

test('kilit kararı sunucu locked alanından okunur, içerik boşluğundan tahmin edilmez', () => {
  const locked = lockedHelper();
  assert.equal(locked({ locked: true, access: 'paid', url: 'https://youtu.be/secret' }), true);
  assert.equal(locked({ locked: false, access: 'paid', url: '', body: '', photos: [], vids: [] }), false);
  assert.equal(locked({ access: 'paid', url: '' }), false, 'locked alanı yoksa içerik boşluğu kilit sayılmaz');
  assert.equal(locked(null), false);
});

test('eski dersler ücretsiz kalır; ücretli video adresi anonim okuyucuda çıkarılır', async () => {
  const res = await channelGet();
  assert.equal(res.code, 200);
  const v = videos(res);
  assert.equal(v[0].url, 'https://youtu.be/old', 'eski içerik ücretsiz');
  assert.notEqual(v[0].locked, true);
  assert.equal(v[1].url, '');
  assert.equal(v[1].locked, true);
  assert.deepEqual(v[1].plans, ['live']);
  assert.equal(v[2].locked, true);
  assert.equal(res.headers['cache-control'], 'private, no-store');
});

test('yalnızca admin tüm derslere erişir; site üyeliği ücretli dersleri açmaz', async () => {
  const admin = await channelGet({ user: { id: 'admin1', email: 'admin@test.dev', admin: true } });
  assert.equal(videos(admin)[1].url, 'https://youtu.be/live-secret');
  assert.equal(videos(admin)[1].locked, false, 'erişilebilir ücretli öğe unlocked bildirilmeli');

  const ref = await channelGet({
    user: { id: 'u2', email: 'ref@test.dev', admin: false },
    tierRows: [{ status: 'verified' }],
  });
  assert.equal(videos(ref)[2].url, '', 'referans onayı ücretli video paketini açmaz');
  assert.equal(videos(ref)[2].locked, true);
});

test('onaylanmış CRM paketi yalnızca kendi derslerini açar', async () => {
  const res = await channelGet({
    user: { id: 'u1', email: 'free@test.dev', admin: false },
    tierRows: [{ status: 'pending' }],
    crmRows: [verifiedRecord('u1', 'live')],
  });
  const v = videos(res);
  assert.equal(v[1].url, 'https://youtu.be/live-secret', 'onaylanan canlı paket açılır');
  assert.ok(!v[1].locked);
  assert.equal(v[2].url, '', 'alınmayan video paketi kilitli kalır');
  assert.equal(v[2].locked, true);
});
test('yeni mentorship ve coaching onayları eski video ve canlı ders kimliklerini de açar', async () => {
  for (const plan of ['mentorship', 'coaching']) {
    const res = await channelGet({ user: { id: 'u1', email: 'fixture@test.dev', admin: false },
      tierRows: [], crmRows: [verifiedRecord('u1', plan)] });
    assert.equal(videos(res)[1].locked, false, plan);
    assert.equal(videos(res)[2].locked, false, plan);
  }
});

test('fon kapısı: onaylı Breakout/Propr 10K+ hesap tam işlem akışını açar', () => {
  const base = { stage: 'verified', plan: 'video', route: 'breakout', firstPurchaseConfirmed: true };
  assert.equal(fundedAccountUsd({ evidence: { accountSize: '10K' } }), 10000);
  assert.equal(fundedAccountUsd({ evidence: { accountDescription: '25K · 1 Step Pro' } }), 25000);
  assert.equal(fundedAccountUsd({ evidence: { accountDescription: '$10,000 Classic' } }), 10000);
  assert.equal(isFundedRecord({ ...base, evidence: { kind: 'breakout', accountSize: '10K' } }), true, '10K breakout');
  assert.equal(isFundedRecord({ ...base, plan: 'personal', route: 'breakout100k', evidence: { kind: 'breakout', accountSize: '100K' } }), true, '100K breakout');
  assert.equal(isFundedRecord({ ...base, route: 'propr', evidence: { kind: 'propr', accountSize: null, accountDescription: '25K · 1 Step Pro', eligibilityReviewRequired: true }, accountEligibilityConfirmed: true }), true, 'propr custom 25K');
  assert.equal(isFundedRecord({ ...base, evidence: { kind: 'breakout', accountSize: '5K' } }), false, '5K altında açmaz');
  assert.equal(isFundedRecord({ ...base, route: 'cash', evidence: { kind: 'trc20' } }), false, 'nakit eğitim ödemesi fon değildir');
  assert.equal(isFundedRecord({ ...base, stage: 'applied', evidence: { kind: 'breakout', accountSize: '25K' } }), false, 'onaysız kayıt açmaz');
  assert.equal(isFundedRecord({ ...base, evidence: null }), true, 'manuel onay + video paketi minimum 10K');
  assert.equal(isFundedRecord({ ...base, firstPurchaseConfirmed: false, evidence: null }), false, 'ilk alım onayı yoksa manuel kayıt yetmez');
});

test('fon kapısı kullanıcının kendi onaylı kaydını bulur; başkasınınki açmaz', async () => {
  const original = globalThis.fetch;
  process.env.EDU_CRM_SECRET = 'unit-edu-secret';
  process.env.SUPABASE_SERVICE_ROLE = 'unit-service-role';
  const fundedId = memberPurchaseId('u9', 'video', 'breakout');
  const rows = [
    { id: fundedId, data: sealRecord(fundedId, { memberId: 'u9', contact: 'u9@test.dev', plan: 'video', route: 'breakout', stage: 'verified', firstPurchaseConfirmed: true, evidence: { kind: 'breakout', accountSize: '10K' } }) },
  ];
  globalThis.fetch = async url => String(url).includes('id=like.educrm_') ? Response.json(rows) : new Response('{}', { status: 404 });
  try {
    assert.equal(await hasFundedAccess({ id: 'u9', email: 'u9@test.dev' }), true);
    assert.equal(await hasFundedAccess({ id: 'other', email: 'other@test.dev' }), false);
    assert.equal(await hasFundedAccess({ id: 'admin1', email: 'a@test.dev', admin: true }), true);
    assert.equal(await hasFundedAccess(null), false);
  } finally { globalThis.fetch = original; }
});

test('reddedilen veya başkasına ait CRM kaydı erişim açmaz', async () => {
  const id = memberPurchaseId('u1', 'live', 'cash');
  const pending = { id, data: sealRecord(id, { memberId: 'u1', plan: 'live', stage: 'applied' }) };
  const other = verifiedRecord('someone-else', 'live');
  const res = await channelGet({
    user: { id: 'u1', email: 'free@test.dev', admin: false },
    tierRows: [],
    crmRows: [pending, other],
  });
  assert.equal(videos(res)[1].locked, true);
});

test('şifreli kanal belgesi ayrı secret ile açılır; DB anahtarı değişse de eğitim içeriği durur', async () => {
  process.env.EDU_CHANNEL_SECRET = 'legacy-channel-secret';
  const sealed = sealChannels(channels(), 'channels');
  process.env.SUPABASE_SERVICE_ROLE = 'rotated-database-key';
  const res = await channelGet({ data: sealed, channelSecret: 'legacy-channel-secret' });
  assert.equal(res.code, 200);
  assert.equal(res.body.data.traders.t1.name, 'Trader Ahmet');
  assert.equal(videos(res)[0].url, 'https://youtu.be/old');
});

test('yanlış şifre anahtarı kanalı boş göstermez, fail-closed olur', async () => {
  const sealed = sealChannels(channels(), 'channels');
  const res = await channelGet({ data: sealed, channelSecret: 'wrong-channel-secret' });
  assert.equal(res.code, 503);
  assert.equal(res.body.error, 'channel_storage_unavailable');
});
