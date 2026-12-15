import { openRecord, contactKey } from './education-crm.mjs';
import { EDU_PLANS } from '../assets/edu-plans-model.mjs';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://fssrtlpjqbavzomynwmg.supabase.co';
const sbHeaders = (key) => ({
  apikey: key,
  ...(String(key).startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }),
  'Content-Type': 'application/json',
});

export const PAID_PLAN_IDS = new Set(EDU_PLANS.map(p => p.id));
export const isPaidItem = v => !!(v && String(v.access || '').toLowerCase() === 'paid');
export function itemPlans(v) {
  const raw = Array.isArray(v && v.plans) ? v.plans.map(x => String(x || '').toLowerCase().slice(0, 20)) : [];
  const list = raw.filter(x => PAID_PLAN_IDS.has(x));
  return list.length ? Array.from(new Set(list)).slice(0, 3) : ['video'];
}

// Onaylanmış CRM kayıtları şifreli tutulur. memberId + stage alanlarına göre
// üyenin hangi paketleri aldığını çıkarır; sırada yalnızca paket kimlikleri döner.
export async function verifiedEduPlans(user) {
  const plans = new Set();
  const key = String(process.env.SUPABASE_SERVICE_ROLE || '').trim();
  if (!user || !user.id || !key) return plans;
  try {
    const headers = sbHeaders(key);
    const url = SUPABASE_URL + '/rest/v1/edu_shared?id=like.' + encodeURIComponent('educrm_%') + '&select=id,data&limit=1000';
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(6000) });
    if (!r.ok) return plans;
    const rows = await r.json();
    if (!Array.isArray(rows)) return plans;
    rows.forEach(row => {
      try {
        const rec = openRecord(row.id, row.data);
        if (rec && rec.memberId === user.id && rec.stage === 'verified' && PAID_PLAN_IDS.has(rec.plan)) {
          plans.add(rec.plan);
          if (['mentorship', 'coaching'].includes(rec.plan)) { plans.add('video'); plans.add('live'); }
          if (rec.plan === 'coaching') { plans.add('personal'); plans.add('mentorship'); }
        }
      } catch (e) { /* başka kayıt tipi */ }
    });
  } catch (e) { /* CRM okunamadıysa kilitli kalır */ }
  return plans;
}

// İşlem akışı fon kapısı: Breakout/Propr'dan 10K ve üzeri hesap alanlar.
// Yalnızca onaylanmış (verified) CRM kayıtları sayılır; nakit eğitim ödemesi
// bu kapıyı açmaz. Hesap büyüklüğü kanıt kaynaktan (accountSize / serbest
// açıklama) okunur; okunamazsa yönetici onay bayrakları + paket minimumu esastır.
export const FUNDED_ACCOUNT_MIN_USD = 10000;
const FUNDED_ROUTES = new Set(['breakout', 'breakout100k', 'propr']);
const PLAN_MINIMUM_USD = { video: 10000, live: 25000, personal: 50000, coaching: 50000, mentorship: 25000 };

function parseSizeText(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 1000 ? value : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.toUpperCase();
  const kMatch = text.match(/(\d+(?:[.,]\d+)?)\s*K\b/);
  if (kMatch) {
    const amount = Number(kMatch[1].replace(',', '.'));
    if (Number.isFinite(amount) && amount > 0) return amount * 1000;
  }
  const plain = text.match(/\$\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,})/) || text.match(/\b(\d{5,7})\b/);
  if (plain) {
    const raw = plain[1];
    const amount = Number(/^\d{1,3}(?:\.\d{3})+$/.test(raw) ? raw.replace(/\./g, '') : raw.replace(/,/g, ''));
    if (Number.isFinite(amount) && amount > 0) return amount;
  }
  return null;
}

export function fundedAccountUsd(record) {
  const evidence = record?.evidence || {};
  return parseSizeText(evidence.accountSize) ?? parseSizeText(evidence.accountDescription);
}

export function isFundedRecord(record) {
  if (!record || record.stage !== 'verified') return false;
  const route = String(record.route || ''), kind = String(record.evidence?.kind || '');
  if (route === 'cash' || kind === 'trc20') return false;
  if (!FUNDED_ROUTES.has(route) && kind !== 'breakout' && kind !== 'propr') return false;
  const size = fundedAccountUsd(record);
  if (size != null) return size >= FUNDED_ACCOUNT_MIN_USD;
  if (record.firstPurchaseConfirmed !== true) return false;
  if (record.evidence?.eligibilityReviewRequired && record.accountEligibilityConfirmed !== true) return false;
  const plan = EDU_PLANS.find(item => item.id === record.plan);
  const minimum = route === 'breakout100k' ? 100000 : (plan?.minimumAccount || PLAN_MINIMUM_USD[record.plan] || null);
  return minimum != null && minimum >= FUNDED_ACCOUNT_MIN_USD;
}

async function userHasFundedRecord(user) {
  const key = String(process.env.SUPABASE_SERVICE_ROLE || '').trim();
  if (!user?.id || !key) return false;
  try {
    const url = SUPABASE_URL + '/rest/v1/edu_shared?id=like.' + encodeURIComponent('educrm_%') + '&select=id,data&limit=1000';
    const r = await fetch(url, { headers: sbHeaders(key), signal: AbortSignal.timeout(6000) });
    if (!r.ok) return false;
    const rows = await r.json();
    if (!Array.isArray(rows)) return false;
    const emailKey = contactKey(user.email);
    for (const row of rows) {
      let rec = null;
      try { rec = openRecord(row.id, row.data); } catch (e) { continue; }
      const emailMatch = emailKey && emailKey.includes('@') && contactKey(rec?.contact) === emailKey;
      if (rec && (rec.memberId === user.id || emailMatch) && isFundedRecord(rec)) return true;
    }
    return false;
  } catch (e) { /* CRM okunamadıysa fon kapısı kapalı kalır, günlük sınır uygulanır */ }
  return false;
}

export async function hasFundedAccess(user) {
  if (!user) return false;
  if (user.admin) return true;
  return userHasFundedRecord(user);
}

export function projectChannels(base, viewer) {
  if (!base || !base.traders || typeof base.traders !== 'object') return base;
  const out = JSON.parse(JSON.stringify(base));
  Object.values(out.traders).forEach(t => {
    const canEdit = channelEditor(t, viewer.user);
    if (!canEdit) { delete t.owner; delete t.editors; }
    t.canEdit = canEdit;
    const secs = (t && t.sections) || {};
    // Owner-designated foundation curriculum. No stored lesson is rewritten.
    const freeSubjects = new Set(['teknik', 'temel', 'psikoloji', 'onchain']);
    Object.keys(secs).forEach(sid => {
      const foundation = freeSubjects.has(sid);
      if (foundation && Array.isArray(t.secMeta)) {
        t.secMeta = t.secMeta.map(section => section.id === sid ? { ...section, access: 'free', plans: [] } : section);
      }
      (Array.isArray(secs[sid]) ? secs[sid] : []).forEach(topic => {
        (Array.isArray(topic && topic.videos) ? topic.videos : []).forEach(v => {
          if (foundation) { v.access = 'free'; v.locked = false; v.plans = []; return; }
          if (!isPaidItem(v)) return;
          if (viewer.privileged || canEdit) { v.locked = false; return; }
          const plans = itemPlans(v);
          if (plans.some(p => viewer.plans.has(p))) { v.locked = false; return; }
          v.url = ''; v.body = ''; v.photos = []; v.vids = [];
          v.tricks = '';
          v.locked = true; v.plans = plans;
        });
      });
    });
  });
  return out;
}

export function channelEditor(channel, user) {
  if (!user) return false;
  const email = String(user.email || '').toLowerCase();
  return !!(user.admin || (email && (String(channel?.owner || '').toLowerCase() === email ||
    (Array.isArray(channel?.editors) && channel.editors.some(value => String(value).toLowerCase() === email)))));
}
