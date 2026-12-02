export const EDU_OFFERS = Object.freeze([
  { id: 'mentorship', name: { tr: 'Video Eğitim + Mentorship', en: 'Video Training + Mentorship' },
    usd: 100, minimumAccount: 25000, account: { tr: '25K ve üzeri', en: '25K or above' },
    groupMonths: 1, groupLessons: 4, privateLessons: 0 },
  { id: 'coaching', name: { tr: 'Personal Coaching', en: 'Personal Coaching' },
    usd: 350, minimumAccount: 50000, account: { tr: '50K ve üzeri', en: '50K or above' },
    groupMonths: 2, groupLessons: 0, privateLessons: null, privateSchedule: { perWeek: 2, months: 2 } },
]);
// Existing purchase IDs retain their original prices and lesson allowances.
export const EDU_PLANS = Object.freeze([
  { id: 'video', name: { tr: 'Video Eğitim', en: 'Video Training' }, usd: 50,
    account: { tr: '10K Classic', en: '10K Classic' }, groupMonths: 1, groupLessons: 0, privateLessons: 0 },
  { id: 'live', name: { tr: 'Canlı Grup Eğitimi', en: 'Live Group Training' }, usd: 99,
    account: { tr: '25K Classic', en: '25K Classic' }, groupMonths: 1, groupLessons: 4, privateLessons: 0 },
  { id: 'personal', name: { tr: 'Personal Coaching', en: 'Personal Coaching' }, usd: 250,
    account: { tr: '50K Classic veya onaylı Pro muadili', en: '50K Classic or an approved Pro equivalent' }, groupMonths: 1, groupLessons: 4, privateLessons: 2,
    upgrade: { account: { tr: '100K Classic', en: '100K Classic' }, privateLessons: 4 } },
  ...EDU_OFFERS,
]);
export const PRIVATE_LESSON_MINUTES = Object.freeze({ min: 90, max: 180 });
// Confirmed by the owner: the existing site TRC20 receiving address also serves Alfa Edu.
export const EDU_PAYMENT = Object.freeze({ currency: 'USDT', network: 'TRC20', address: 'TPipnkFzdUF8Vb5cPpuwNLyRR6wcePxqG6' });
export function eduQuestionURL(id, lang = 'tr') {
  const plan = EDU_PLANS.find(p => p.id === id);
  if (!plan) return null;
  return 'https://t.me/traderahmetd?text=' + encodeURIComponent(lang === 'en'
    ? 'Hello, I have a question about Alfa Edu — ' + plan.name.en + '.'
    : 'Merhaba, Alfa Edu — ' + plan.name.tr + ' hakkında bir sorum var.');
}
export function eduApplicationURL(id, route = 'cash', lang = 'tr') {
  const plan = EDU_PLANS.find(p => p.id === id);
  if (!plan || !['cash', 'breakout', 'breakout100k'].includes(route) || (route === 'breakout100k' && !plan.upgrade)) return null;
  const en = lang === 'en';
  const account = route === 'breakout100k' ? plan.upgrade.account : plan.account;
  const lessonNote = route === 'breakout100k' ? (en ? ' Private lessons: 4 total instead of 2.' : ' Özel ders hakkı: 2 yerine toplam 4 birebir ders.') : '';
  const message = en
    ? 'Hello, I would like to apply for Alfa Edu — ' + plan.name.en + '. ' + (route === 'cash' ? 'Education price: $' + plan.usd + '.' : 'Breakout first-purchase offer: ' + account.en + '.' + lessonNote + ' Partner code: ALFA. Please confirm the referral link and first-purchase eligibility before I buy.')
    : 'Merhaba, Alfa Edu — ' + plan.name.tr + ' paketine başvurmak istiyorum. ' + (route === 'cash' ? 'Eğitim ücreti: ' + plan.usd + ' dolar.' : 'Breakout ilk hesap alımı fırsatı: ' + account.tr + '.' + lessonNote + ' Partner kodu: ALFA. Satın almadan önce referans bağlantısını ve ilk alım uygunluğumu teyit etmek istiyorum.');
  return 'https://t.me/traderahmetd?text=' + encodeURIComponent(message);
}
