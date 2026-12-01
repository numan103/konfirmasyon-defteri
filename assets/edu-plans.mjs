import { EDU_PLANS, eduQuestionURL } from './edu-plans-model.mjs?v=4';
const root = document.getElementById('eduplans-root');
if (root) {
  const text = (tr, en) => window.LANG === 'en' ? en : tr;
  const el = (tag, content, cls) => {
    const node = document.createElement(tag);
    if (content !== undefined) node.textContent = content;
    if (cls) node.className = cls;
    return node;
  };
  function link(label, href, cls = 'btn') {
    const node = el('a', label, cls); node.href = href;
    if (href.startsWith('https://')) { node.target = '_blank'; node.rel = 'noopener noreferrer'; }
    else node.onclick = event => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault(); window.showPage('egitim');
    };
    return node;
  }
  function render() {
    root.replaceChildren();
    const hero = el('section', undefined, 'eduplans-hero'), copy = el('div');
    copy.append(el('span', 'ALFA EDU · ' + text('EĞİTİM', 'EDUCATION'), 'eduplans-kicker'),
      el('h1', text('Bilgiyi işlem disiplinine dönüştür.', 'Turn knowledge into trading discipline.')),
      el('p', text('Grafiği okumakla başla. Riskini planla, yaklaşımını geliştir. Kendi hızında videolar, canlı uygulama veya sana özel birebir eğitimle ilerle.', 'Start by reading the chart. Plan your risk and develop your approach. Learn through self-paced videos, live practice or tailored one-to-one sessions.'), 'eduplans-lead'));
    const chips = el('div', undefined, 'eduplans-chips');
    [text('∞ Ömür boyu video', '∞ Lifetime videos'), text('◉ Canlı eğitim', '◉ Live training'), text('↗ Birebir odak', '↗ Personal focus')].forEach(label => chips.appendChild(el('span', label)));
    copy.appendChild(chips);
    const actions = el('div', undefined, 'eduplans-actions');
    const choose = el('button', text('Eğitimleri karşılaştır ↓', 'Compare training options ↓'), 'btn solid');
    choose.type = 'button'; choose.onclick = () => root.querySelector('.eduplans-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    actions.append(choose, link(text('Derslerime git →', 'Go to my courses →'), '?page=egitim'));
    copy.appendChild(actions);
    const art = el('figure', undefined, 'eduplans-art'), img = el('img');
    img.src = '/assets/edu-apply-poster.webp?v=1';
    img.alt = text('ALFA EDU eğitim paketleri: video, canlı grup ve birebir eğitim seçenekleri', 'ALFA EDU education: video, live group and one-to-one training options');
    img.loading = 'eager'; img.width = 1122; img.height = 1402;
    art.appendChild(img);
    hero.append(copy, art); root.appendChild(hero);
    const flow = el('section', undefined, 'eduplans-flow'); flow.setAttribute('aria-label', text('Üç adımda katıl', 'Join in three steps'));
    [[text('Paketini seç', 'Choose a package'), text('Video · Canlı · Birebir', 'Video · Live · Personal')],
      [text('Katılım yolunu seç', 'Choose how to join'), text('USDT / TRC20, Breakout veya Propr', 'USDT / TRC20, Breakout or Propr')],
      [text('Bilgini gönder', 'Submit your details'), text('Onayını siteden takip et', 'Track your review here')]].forEach(([title, body], i) => {
      const step = el('div'); step.append(el('b', '0' + (i + 1)), el('strong', title), el('span', body)); flow.appendChild(step);
    });
    const partner = el('section', undefined, 'eduplans-partnership');
    partner.setAttribute('aria-label', text('Breakout partnerliği', 'Breakout partnership'));
    const poster = el('img');
    poster.src = '/assets/partners/breakout-trader-ahmet.jpg';
    poster.alt = text('Breakout × Trader Ahmet partnerlik duyurusu. Kod: ALFA. breakoutprop.com', 'Breakout × Trader Ahmet partnership announcement. Code: ALFA. breakoutprop.com');
    poster.width = 1280; poster.height = 720; poster.loading = 'lazy';
    const partnerCopy = el('div', undefined, 'eduplans-partnership-copy');
    partnerCopy.append(el('span', text('PARTNERLİK DUYURUSU', 'PARTNERSHIP ANNOUNCEMENT'), 'eduplans-kicker'),
      el('h2', 'Breakout × Trader Ahmet'),
      el('p', text('ALFA referansıyla uygun ilk hesap alımını eğitim fırsatına dönüştür. Satın almadan önce katılım koşullarını kontrol et.', 'Turn a qualifying first account purchase through ALFA into a training opportunity. Check eligibility before buying.')));
    const codeRow = el('div', undefined, 'eduplans-code');
    const code = el('code', 'ALFA'), copyCode = el('button', text('Kodu kopyala', 'Copy code'), 'btn');
    copyCode.type = 'button';
    const copyStatus = el('span', '', 'eduplans-copy-status'); copyStatus.setAttribute('role', 'status');
    copyCode.onclick = async () => {
      try {
        await navigator.clipboard.writeText('ALFA');
        copyStatus.textContent = text('Kopyalandı', 'Copied');
      } catch {
        copyStatus.textContent = text('Kopyalanamadı; ALFA kodunu elle kopyala.', 'Could not copy; copy ALFA manually.');
      }
    };
    codeRow.append(el('span', text('Partner kodu', 'Partner code')), code, copyCode);
    partnerCopy.append(codeRow, copyStatus,
      link(text('Breakout’u ziyaret et ↗', 'Visit Breakout ↗'), 'https://www.breakoutprop.com/', 'btn solid'),
      el('small', text('Classic, Pro, Turbo veya başka hesap: aldığını yazabilirsin. Referans/ilk alım ve eğitim uygunluğu manuel incelenir. Otomatik erişim açılmaz.', 'Classic, Pro, Turbo or another account: enter what you purchased. Referral/first-purchase and training eligibility are manually reviewed. No automatic access.')));
    partner.append(poster, partnerCopy);
    const intro = el('div', undefined, 'eduplans-intro');
    intro.append(el('h2', text('Nasıl öğrenmek istiyorsun?', 'How would you like to learn?')),
      el('p', text('Üst paket, önceki hakları da içerir. Videolar kalıcı; ders/grup hakları ilk dönem içindir.', 'Higher packages include previous benefits. Videos stay accessible; lessons/groups cover the initial period.')),
      el('p', text('Breakout fırsatları yalnızca bizim referansımızdan ilk kayıt ve uygun ilk hesap alımına özeldir. Başka hesap türünü yazabilirsin; uygunluğu onayda netleşir.', 'Breakout offers apply only to first-time signup through our referral and a qualifying first account purchase. You may enter other account types; eligibility is determined in review.'), 'eduplans-offer-note'));
    const free = el('section', undefined, 'eduplans-free'); free.id = 'education-free';
    free.append(el('span', text('01 · ÜCRETSİZ EĞİTİM', '01 · FREE EDUCATION'), 'eduplans-kicker'),
      el('h2', text('Temelini ücretsiz oluştur.', 'Build your foundation for free.')),
      el('p', text('Bu konular ücretli paket değildir. Eğitim kütüphanesinde ücretsiz içeriklerle başla.', 'These topics are not paid packages. Start with free content in the course library.')));
    const freeTopics = el('div', undefined, 'eduplans-free-topics');
    [['teknik', 'Teknik Analiz', 'Technical Analysis'], ['temel', 'Temel Analiz', 'Fundamental Analysis'],
      ['psikoloji', 'Trade Psikolojisi', 'Trading Psychology'], ['onchain', 'Onchain Analizi', 'Onchain Analysis']].forEach(([id, tr, en]) => {
      const entry = link(text(tr, en) + ' →', '?page=egitim');
      entry.dataset.freeCourse = id;
      entry.onclick = event => { event.preventDefault(); window.showPage('egitim'); window.eduOpenFreeTopic?.(id); };
      freeTopics.appendChild(entry);
    });
    free.appendChild(freeTopics); root.appendChild(free);
    intro.prepend(el('span', text('02 · ÜCRETLİ EĞİTİM', '02 · PAID EDUCATION'), 'eduplans-kicker'));
    root.appendChild(intro);
    const grid = el('div', undefined, 'eduplans-grid');
    EDU_PLANS.forEach((plan, index) => {
      const card = el('article', undefined, 'eduplan' + (plan.id === 'personal' ? ' featured' : '')); card.dataset.plan = plan.id;
      const cover = el('div', undefined, 'eduplan-cover'), photo = el('img');
      photo.src = '/assets/' + { video: 'edu-technical.jpg', live: 'edu-fundamental.jpg', personal: 'edu-advanced.jpg' }[plan.id];
      photo.alt = text('Temsili eğitim ve grafik görseli', 'Illustrative training and chart photo'); photo.width = 960; photo.height = 540; photo.loading = 'lazy';
      cover.append(photo, el('span', [text('Kendi hızında', 'At your pace'), text('Birlikte ilerle', 'Progress together'), text('Sana özel', 'Made for you')][index])); card.appendChild(cover);
      card.append(el('span', '0' + (index + 1), 'eduplan-level'), el('h3', plan.id === 'live' ? text('Mentorship', 'Mentorship') : text(plan.name.tr, plan.name.en)),
        el('div', '$' + plan.usd, 'eduplan-price'),
        el('div', plan.id === 'video' ? text('Tek ödeme · kalıcı video hakkı', 'One-time · lifetime videos') : text('İlk ay grup ve belirtilen ders hakları', 'First-month group access and listed lesson allowances'), 'eduplan-period'),
        el('div', text('Breakout veya Propr: ', 'Breakout or Propr: ') + { video: '10K+', live: '25K+', personal: '50K+' }[plan.id], 'eduplan-account'));
      const list = el('ul');
      const benefits = [text('Ömür boyu eğitim videoları', 'Lifetime training videos'), text('İlk ay grup erişimi', 'First month of group access')];
      if (plan.groupLessons) benefits.push(text('Haftalık canlı grup eğitimi · ilk ay 4 ders', 'Weekly live group training · 4 lessons in the first month'));
      if (plan.privateLessons) benefits.push(text(plan.privateLessons + ' adet birebir özel ders — toplam', plan.privateLessons + ' private one-to-one lessons — total'), text('Her özel ders 1,5–3 saat', 'Each private lesson lasts 1.5–3 hours'));
      benefits.forEach(benefit => list.appendChild(el('li', benefit)));
      card.appendChild(list);
      if (plan.groupLessons) {
        const liveDetails = el('details', undefined, 'eduplan-live-details');
        liveDetails.append(el('summary', text('Canlıda neler var?', 'What’s covered live?')), el('p', text('Canlı konu anlatımı, market analizi, işlem değerlendirme ve soru-cevap.', 'Live teaching, market analysis, trade reviews and Q&A.'))); card.appendChild(liveDetails);
      }
      if (index) card.appendChild(el('small', text('Önceki paketlerin tüm hakları dahil.', 'Includes all previous package benefits.')));
      if (plan.upgrade) {
        const upgrade = el('div', undefined, 'eduplan-upgrade');
        upgrade.append(el('strong', text('100K Classic ilk alımında: 4 özel ders', '100K Classic first purchase: 4 private lessons')),
          el('p', text('Aynı pakette özel ders hakkın 2 yerine toplam 4 olur. Ek bir paket değil.', 'In the same package, your allowance increases from 2 to 4 total. Not a separate package.')));
        card.appendChild(upgrade);
      }
      const buttons = el('div', undefined, 'eduplan-buttons');
      function checkout(label, route, solid = false) {
        const button = el('button', label, 'btn' + (solid ? ' solid' : '')); button.type = 'button';
        button.dataset.eduApply = plan.id; button.dataset.eduRoute = route; button.dataset.anCta = 'education-checkout';
        button.dataset.product = 'education'; button.dataset.plan = plan.id; button.dataset.route = route;
        return button;
      }
      buttons.append(checkout(text(plan.usd + ' USDT · TRC20 ile katıl', plan.usd + ' USDT · Join via TRC20'), 'cash', true),
        checkout(text('Breakout hesabıyla katıl', 'Join with a Breakout account'), 'breakout'),
        checkout(text('Propr hesabıyla katıl', 'Join with a Propr account'), 'propr'));
      if (plan.upgrade) {
        buttons.appendChild(checkout(text('100K alımını bildir · 4 özel ders', 'Submit 100K purchase · 4 private lessons'), 'breakout100k'));
      }
      const question = link(text('Sorum var ↗', 'I have a question ↗'), eduQuestionURL(plan.id, window.LANG));
      question.dataset.product = 'education'; question.dataset.plan = plan.id; question.dataset.route = 'undecided'; buttons.appendChild(question);
      card.appendChild(buttons); grid.appendChild(card);
    });
    root.appendChild(grid);
    const rules = el('section', undefined, 'eduplans-rules'); rules.id = 'education-conditions';
    const rulesTitle = el('h2', text('Katılım koşulları · İki ayrı yol', 'Joining conditions · Two separate routes'));
    rulesTitle.id = 'education-conditions-title'; rules.setAttribute('aria-labelledby', rulesTitle.id);
    rules.appendChild(rulesTitle);
    function ruleCard(id, title, items) {
      const card = el('article', undefined, 'eduplans-rule-card'); card.id = id;
      card.appendChild(el('h3', title));
      const list = el('ul'); items.forEach(item => list.appendChild(el('li', item))); card.appendChild(list);
      return card;
    }
    rules.append(
      ruleCard('education-paid-rules', text('Ücretli eğitim', 'Paid training'), [
        EDU_PLANS.map(plan => text(plan.name.tr, plan.name.en) + ': ' + plan.usd + ' USDT').join(' · '),
        text('Ödeme USDT / TRC20 ile yapılır. Doğru ağ, alıcı adresi ve sabit tutar başvuru ekranında gösterilir; göndermeden önce kontrol et.', 'Payment uses USDT / TRC20. Check the network, recipient address and fixed amount shown in the application before sending.'),
        text('Ödemeden sonra TXID ve iletişim bilgilerini bildir. Ödeme manuel incelenir; form göndermek veya işlem kimliği paylaşmak erişimi otomatik açmaz.', 'After payment, submit your TXID and contact details. Payment is manually reviewed; submitting a form or transaction ID does not automatically grant access.'),
        text('Onayla birlikte video hakkı ömür boyu, grup erişimi ilk ay içindir. Canlı ve özel ders adetleri seçtiğin eğitime bağlıdır; otomatik yenilenmez.', 'After approval, videos are available for life and group access covers the first month. Live and private lesson allowances depend on the selected training and do not renew automatically.'),
      ]),
      ruleCard('education-breakout-rules', text('Breakout ile eğitim', 'Training through Breakout'), [
        text('Yalnızca bizim referansımızdan ilk kayıt ve uygun ilk hesap alımı içindir. ALFA kodunu kullan; referans ve ilk alım uygunluğunu satın almadan önce teyit et.', 'For first signup through our referral and a qualifying first account purchase only. Use ALFA and confirm referral and first-purchase eligibility before buying.'),
        ...EDU_PLANS.map(plan => text(plan.account.tr, plan.account.en) + ' → ' + text(plan.name.tr, plan.name.en)),
        text('100K Classic ilk alımında Personal Coaching içindeki özel ders hakkı 2 yerine toplam 4 olur; ayrı bir paket değildir.', 'On a first 100K Classic purchase, Personal Coaching includes 4 private lessons total instead of 2; this is not a separate package.'),
        text('Hesabın tam adını ve satın alım bilgilerini bildir. Pro / Turbo / 1 Step gibi diğer hesaplarda eğitim uygunluğu ayrıca manuel onaylanır; erişim otomatik açılmaz.', 'Submit the exact account name and purchase details. Other accounts such as Pro / Turbo / 1 Step require manual eligibility approval; access is not automatic.'),
      ]),
    );
    const continuation = el('div', undefined, 'eduplans-continuation');
    continuation.append(el('h3', text('Videolar kalıcı. Grup devamı koşullu.', 'Videos stay. Continued group access has conditions.')),
      el('p', text('İkinci aydan itibaren grupta kalmak için bizim referansımızla OKX veya Bybit’e katılıp işlemlerini orada yapman gerekir. Devam uygunluğu doğrulanır; bu şart ömür boyu video hakkını etkilemez.', 'From month two, staying in the group requires joining OKX or Bybit through our referral and carrying out your trading there. Continuing eligibility is verified; this does not affect lifetime video access.')));
    rules.appendChild(continuation);
    root.append(flow, rules, partner);
    const propr = el('section', undefined, 'eduplans-propr'); propr.id = 'education-propr-rules';
    const proprCopy = el('div'), proprPoster = el('img');
    proprPoster.src = '/assets/partners/propr-trader-ahmet.jpg?v=1';
    proprPoster.alt = 'Propr × Trader Ahmet · app.propr.xyz/r/TRADERAHMET';
    proprPoster.width = 1125; proprPoster.height = 2000; proprPoster.loading = 'lazy';
    proprCopy.append(el('span', text('PARTNER · PROPR', 'PARTNER · PROPR'), 'eduplans-kicker'),
      el('h2', 'Propr × Trader Ahmet'),
      el('p', text('10K+ → Video eğitim · 25K+ → Mentorship + işlem grubu · 50K+ → Birebir eğitim ve ek dersler. Üst seviye önceki eğitim haklarını içerir.', '10K+ → Video training · 25K+ → Mentorship + trading group · 50K+ → Personal training and additional lessons. Higher tiers include previous training benefits.')),
      el('p', text('Kod: traderahmet', 'Code: traderahmet')),
      link(text('Propr’dan hesap al ↗', 'Buy an account on Propr ↗'), 'https://app.propr.xyz/r/TRADERAHMET', 'btn solid'),
      el('small', text('Referans üzerinden alımını başvuruda bildir. Hesap büyüklüğü satın alma fiyatı değildir. Alım ve eğitim uygunluğu manuel doğrulanır; otomatik erişim veya kazanç garantisi yoktur. İşlem kuralları Propr’a aittir.', 'Submit your referral purchase for review. Account size is not the purchase price. Purchase and training eligibility are manually verified; no automatic access or profit guarantee. Propr sets its own trading rules.')));
    propr.append(proprPoster, proprCopy); root.appendChild(propr);
    partnerCopy.appendChild(el('small', text('Breakout’un işlem, değerlendirme ve ödeme kuralları firmaya aittir. Hesap türüne göre güncel kuralları satın almadan önce Breakout’un kendi sitesinden kontrol et.', 'Breakout sets its own trading, evaluation and payout rules. Before buying, check the current rules for the selected account on Breakout’s own website.')));
    root.appendChild(el('h2', text('Merak edilenler · Kısa cevaplar', 'Quick answers'), 'eduplans-faq-title'));
    const terms = el('div', undefined, 'eduplans-terms');
    const notes = [
      [text('01 · Video hakkın kalıcı', '01 · Your videos stay accessible'), text('Uygun eğitim ödemesi veya Breakout satın alımı doğrulandıktan sonra video hakkın ömür boyu sürer. Sonradan gruptan ayrılman bu hakkı kaldırmaz.', 'After a qualifying education payment or Breakout purchase is verified, your video access lasts for life. Leaving the group later does not remove that right.')],
      [text('02 · İkinci aydan itibaren grup', '02 · Group access from month two'), text('Grupta kalmak için bizim referansımızla OKX veya Bybit’e katılıp işlemlerini orada yapman gerekir. Devam uygunluğu doğrulanır. Bu şart kalıcı video hakkını etkilemez.', 'To stay in the group, join OKX or Bybit through our referral and carry out your trading there. Continuing eligibility is verified. This condition does not affect lifetime video access.')],
      [text('03 · Özel ders, gerçekten kişiye özel', '03 · Truly personal lessons'), text('İster sıfırdan başla ister deneyimli ol: strateji, risk yönetimi, psikoloji ve uygulamadaki ihtiyaçlarına göre plan hazırlanır. Her birebir görüşme öğrencinin durumuna göre 1,5–3 saattir. Funded değerlendirmesine hazırlıkta destek sağlanır; başarı veya kazanç garantisi verilmez.', 'Whether you are starting out or experienced, we tailor strategy, risk management, psychology and execution work to your needs. Each private session lasts 1.5–3 hours depending on the student. We support funded evaluation preparation, without guaranteeing success or profit.')],
      [text('04 · Öde / hesabını al → Bildir → Onay bekle', '04 · Pay / buy an account → Submit → Await review'), text('TRC20 yolunda ekrandaki sabit USDT tutarını gönderip TXID’ni bildir. Breakout yolunda ALFA referansı ile ilk kayıt/alım bilgilerini ve aldığın hesabın tam adını gönder. Classic dışındaki hesapların eğitim uygunluğu ayrıca onaylanır. Bildirimler manuel incelenir; form göndermek ödeme veya erişim onayı değildir. Soru sormak isteğe bağlıdır. Birebir dersler ve ilk paket ders adetleri otomatik yenilenmez.', 'For TRC20, send the displayed fixed USDT amount and submit your TXID. For Breakout, submit first signup/purchase details through ALFA and the exact account name. Non-Classic account eligibility needs separate approval. Submissions are manually reviewed, not payment or access approval. Questions are optional. Private lessons and initial package lesson allowances do not renew automatically.')],
    ];
    notes.forEach(([title, body]) => { const note = el('details', undefined, 'eduplans-term'); note.append(el('summary', title), el('p', body)); terms.appendChild(note); });
    root.append(terms, el('p', text('10K / 25K / 50K / 100K hesap büyüklüğüdür, hesap satın alma ücreti değildir. Eğitim ücretleri ile Breakout hesap ücretleri ayrı seçeneklerdir. Referanslı satın alımlardan komisyon kazanabiliriz. Prop değerlendirme ve ödeme kuralları ilgili firmaya aittir. Başvuru düğmeleri ödeme almaz veya otomatik erişim açmaz.', '10K / 25K / 50K / 100K describe account sizes, not purchase prices. Education fees and Breakout account fees are alternative routes. We may earn referral commissions. Prop evaluation and payout rules belong to the provider. Application buttons do not collect payment or automatically unlock access.'), 'eduplans-disclosure'));
    // Partner şeridi bu sayfadan kaldırıldı; assets/site-partners.mjs onu
    // artık tüm sayfaların en altına ortak olarak ekliyor.
  }
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();
}
