import { EDU_OFFERS } from './edu-plans-model.mjs?v=6';
import { CURRICULUM } from './edu-curriculum.mjs?v=1';

const text = (tr, en) => window.LANG === 'en' ? en : tr;
const el = (tag, value, cls) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (cls) node.className = cls;
  return node;
};
function link(label, href, cls = 'btn') {
  const node = el('a', label, cls); node.href = href;
  if (href.startsWith('https://')) { node.target = '_blank'; node.rel = 'noopener noreferrer'; }
  return node;
}
function accordionItem(id, title, cls = '') {
  const node = el('details', undefined, cls); node.id = id;
  const summary = el('summary', undefined); summary.textContent = title;
  node.appendChild(summary); return node;
}
function renderEducation() {
  const root = document.getElementById('eduplans-root'); if (!root) return;
  root.replaceChildren(); root.classList.add('edu-simple');
  // 1. Compact welcome title
  const hero = section('education-start', text('Eğitimden uygulamaya.', 'From learning to practice.'), 'eduplans-hero');
  hero.prepend(el('span', 'ALFA EDU', 'eduplans-kicker'));
  hero.append(el('p', text('Ücretsiz videolarla başla; mentorship veya birebir çalışmayla sürecini geliştir.', 'Start with free videos, then develop your process through mentorship or personal coaching.'), 'eduplans-lead'));

  // 2. Free video library: 4 icon+description cards
  const free = section('education-free', text('Ücretsiz video kütüphanesi', 'Free video library'), 'eduplans-free');
  free.append(el('p', text('Yeni kayıt ve premium üyeler için aynı ücretsiz erişim. Bu dersleri izlemek için eğitim paketi satın alman gerekmez.', 'The same free access for new and premium members. No education purchase is required for these lessons.')));
  const topics = el('div', undefined, 'eduplans-free-topics');
  for (const [id, tr, en] of [['teknik', 'Teknik Analiz', 'Technical Analysis'], ['temel', 'Temel Analiz', 'Fundamental Analysis'],
    ['psikoloji', 'Trade Psikolojisi', 'Trading Psychology'], ['onchain', 'Onchain Veriler', 'Onchain Data']]) {
    const card = el('article', undefined, 'eduplans-free-card');
    const iconMap = { teknik: '📈', temel: '📊', psikoloji: '🧘', onchain: '🔗' };
    card.append(el('span', iconMap[id], 'eduplans-free-icon'), el('h3', text(tr, en)), el('p', text('Giriş seviyesinde derste bulunan temel konular.', 'Core topics at beginner level.')));
    topics.appendChild(card);
  }
  free.appendChild(topics); root.appendChild(free);

  // 3. Two package cards: Mentorship ($100) and Personal Coaching ($350) - only "Programı incele" button
  const paid = section('education-paid', text('Birlikte ilerlemek için iki seçenek', 'Two ways to learn together'), 'eduplans-paid');
  paid.append(el('p', text('İkisi de aynı video programını içerir. Fark, birebir çalışma ve süredir.', 'Both include the same video programme. The difference is one-to-one work and duration.')));
  const grid = el('div', undefined, 'eduplans-grid');
  EDU_OFFERS.forEach(plan => {
    const card = el('article', undefined, 'eduplan-card'); card.dataset.plan = plan.id;
    card.append(el('h3', text(plan.name.tr, plan.name.en)), el('div', '$' + plan.usd, 'eduplan-price-small'),
      el('p', text(plan.id === 'mentorship' ? '25K ve üzeri Breakout / Propr hesabıyla' : '50K ve üzeri Breakout / Propr hesabıyla', plan.id === 'mentorship' ? '25K or above Breakout / Propr account' : '50K or above Breakout / Propr account')),
      el('button', text('Programı incele →', 'Programme review →'), 'btn-solid eduplan-cta'));
    card.dataset.eduPlan = plan.id;
    // "Programı incele" button shows Breakout/Propr options
    card.querySelector('.eduplan-cta').onclick = e => {
      e.preventDefault(); window.showPage('eduplans');
      // Show Breakout/Propr selection modal/section
      const existing = document.querySelector('.eduplans-route-selector');
      if (existing) return;
      const selector = el('div', undefined, 'eduplans-route-selector');
      selector.innerHTML = `
        <h3>${plan.id === 'mentorship' ? 'Mentorship ($100)' : 'Personal Coaching ($350)'} — Katılım Seçenekleri</h3>
        <p>${plan.id === 'mentorship' ? '25K+ Breakout/Propr ile giriş' : '50K+ Breakout/Propr ile giriş'}</p>
        <div class="eduplans-route-options">
          <button data-route="breakout" class="btn">${text('Breakout alımı bildir', 'Submit Breakout purchase')}</button>
          <button data-route="propr" class="btn">${text('Propr alımı bildir', 'Submit Propr purchase')}</button>
          <button data-route="cash" class="btn-solid">${text('Ücretle katıl', 'Join by payment')}</button>
        </div>
        <small>${text('Partner kodu: ALFA', 'Partner code: ALFA')}</small>
        <small class="eduplans-eligibility">${text(plan.id === 'mentorship' ? 'Mentorship için 25K+, coaching için 50K+ hesap büyüklüğü gerekir.' : 'Coaching için 50K+ hesap büyüklüğü gerekir.', plan.id === 'mentorship' ? 'Mentorship requires 25K+ and coaching 50K+ account size.' : '')}</small>
        <small class="eduplans-disclaimer">${text('Alım, referans ve eğitim uygunluğu manuel incelenir; form göndermek veya işlem kimliği paylaşmak erişimi otomatik açmaz. Hesap büyüklüğü satın alma ücreti değildir. Prop işlem/değerlendirme kuralları firmaya aittir; kazanç garantisi verilmez.', plan.id === 'mentorship' ? 'Purchase, referral and training eligibility are manually reviewed. Submitting an application or transaction ID does not automatically unlock access. Account size is not the purchase price. Provider rules apply; no profit guarantee.' : '')}</small>
        <button class="btn" data-close>${text('Kapat', 'Close')}</button>
      `;
      root.appendChild(selector);
      // Focus trap / close handling
      selector.querySelector('[data-close]').onclick = e => { selector.remove(); };
      document.addEventListener('click', (e) => { if (!selector.contains(e.target)) selector.remove(); });
    };
    grid.appendChild(card);
  });
  paid.appendChild(grid); root.appendChild(paid);

  // 4. Education curriculum: accordion, default closed
  const curriculum = section('education-programme', text('Eğitim müfredatı', 'Education curriculum'), 'edu-curriculum');
  curriculum.append(el('p', text('Teknik temelden işlem planına; gönderdiğimiz eğitim programı tek bakışta.', 'From technical foundations to a trading plan: the programme at a glance.')));
  const accordion = el('div', undefined, 'edu-accordion');
  CURRICULUM.forEach(subject => {
    const item = accordionItem('edu-acc-' + subject.tr, text(subject.tr, subject.en));
    const body = el('div', undefined, 'edu-accordion-body');
    subject.items.forEach(([tr, en]) => body.appendChild(el('p', text(tr, en))));
    item.appendChild(body); accordion.appendChild(item);
  });
  curriculum.appendChild(accordion); root.appendChild(curriculum);

  // 5. Real student reviews: compact horizontal cards
  const alumni = section('education-alumni', text('Gerçek öğrenci yorumları', 'Real student reviews'), 'edu-alumni');
  alumni.append(el('p', text('Paylaşılan eski öğrenci mesajlarından kısa alıntılar. Kişisel deneyimlerdir; sonuç veya kazanç guarantee değildir.', 'Short excerpts from shared alumni messages. Individual experiences, not a guarantee of results or profits.')));
  const quotes = el('div', undefined, 'edu-alumni-grid');
  for (const [name, quote] of [
    ['Zeq', 'Sadece strateji değil düşünce tarzım da gelişti diyebilirim.'],
    ['Klaus', 'Son 2 ayda gerek psikoloji gerek sistem anlamında bir çok davranışımın değiştiğini fark Ettim.'],
    ['Mehmet Emin', 'Bir diğer husus marketi anlamak yani bir nevi başka yönden algılamak.'],
  ]) {
    const card = el('article', undefined, 'edu-alumni-card');
    card.append(el('blockquote', quote), el('figcaption', name));
    quotes.appendChild(card);
  }
  alumni.appendChild(quotes); root.appendChild(alumni);

  // 6. FAQ section
  const faq = section('education-faq', text('Sık sorulan sorular', 'Frequently Asked Questions'), 'edu-faq');
  faq.append(el('p', text('Eğitim hakları, erişim ve uygulama sürecile ilgili sık sorulan sorular.', 'Frequently asked questions about training rights, access and application process.')));
  const faqGrid = el('div', undefined, 'edu-faq-grid');
  const faqs = [
    [text('Eğitim paketini nasıl alabilirim?', 'How do I purchase a training package?'), text('Eğitim uygulaması sonrası USDT/TRC20 cüzdan adresi ve tutar kontrol edilir. Ödeme sonrası TXID gönderilerek erişim açılır.', 'After Edu application, USDT/TRC20 wallet address and amount are checked. After payment TXID is sent and access is unlocked.')],
    [text('Hangi hesap büyüklüğüne ihtiyacım var?', 'What account size do I need?'), text('Mentorship için 25K+, Personal Coaching için 50K+ Breakout/Propr hesabı.', 'Mentorship requires 25K+, Personal Coaching requires 50K+ Breakout/Propr account.')],
    [text('Eğitim haklarıma erişim nasıl açılır?', 'How is access to my training rights unlocked?'), text('Uygulama formundaki USDT/TRC20 adresi ve TXID gönderilerek manuel incelenir. Onaydan sonra ders paneline giriş sağlar.', 'Application form USDT/TRC20 address and TXID submission are manually reviewed. After approval, access to lesson panel is provided.')],
    [text('Breakout ve Propr farkı nedir?', 'What is the difference between Breakout and Propr?'), text('Breakout: ALFA referansıyla ilk hesap alımı. Propr: traderahmet kodu ve partner bağlantısıyla uygun alım.', 'Breakout: first purchase through ALFA referral. Propr: qualifying purchase through traderahmet and partner link.')],
  ];
  faqs.forEach(([q, a]) => {
    const item = el('details', undefined, 'edu-faq-item'); item.open = false; // Default closed
    const summary = el('summary'); summary.textContent = q; item.appendChild(summary);
    const answer = el('p'); answer.textContent = a; item.appendChild(answer);
    faqGrid.appendChild(item);
  });
  faq.appendChild(faqGrid); root.appendChild(faq);
}
function renderHome() {
  const root = document.getElementById('home-education-entry'); if (!root) return;
  root.replaceChildren();
  // 1. Compact welcome title
  root.append(el('span', 'ALFA EDU', 'eduplans-kicker'), el('h2', text('Eğitimden uygulamaya.', 'From learning to practice.')),
    el('p', text('Ücretsiz videolarla başla; mentorship veya birebir çalışmayla sürecini geliştir.', 'Start with free videos, then develop your process through mentorship or personal coaching.')));
  // 2. Free video library: 4 kategori ikonlu kart
  const free = el('div', undefined, 'home-edu-free'); free.className = 'home-edu-section';
  free.append(el('h3', text('Ücretsiz video kütüphanesi', 'Free video library')));
  free.append(el('p', text('Yeni kayıt ve premium üyeler için aynı ücretsiz erişim. Bu dersleri izlemek için eğitim paketi satın alman gerekmez.', 'The same free access for new and premium members. No education purchase is required for these lessons.')));
  const freeGrid = el('div', undefined, 'home-edu-free-grid');
  for (const [id, tr, en] of [['teknik', 'Teknik Analiz', 'Technical Analysis'], ['temel', 'Temel Analiz', 'Fundamental Analysis'],
    ['psikoloji', 'Trade Psikolojisi', 'Trading Psychology'], ['onchain', 'Onchain Veriler', 'Onchain Data']]) {
    const card = el('article', undefined, 'home-edu-free-card');
    const iconMap = { teknik: '📈', temel: '📊', psikoloji: '🧘', onchain: '🔗' };
    card.append(el('span', iconMap[id]), el('h3', text(tr, en)), el('p', text('Giriş seviyesinde derste bulunan temel konular.', 'Core topics at beginner level.')));
    freeGrid.appendChild(card);
  }
  free.appendChild(freeGrid);
  // 3. Two package cards: Mentorship ($100) and Personal Coaching ($350) - only "Programı incele" button
  const paid = el('div', undefined, 'home-edu-paid'); paid.className = 'home-edu-section';
  paid.append(el('h3', text('Birlikte ilerlemek için iki seçenek', 'Two ways to learn together')));
  paid.append(el('p', text('İkisi de aynı video programını içerir. Fark, birebir çalışma ve süredir.', 'Both include the same video programme. The difference is one-to-one work and duration.')));
  const paidGrid = el('div', undefined, 'home-edu-paid-grid');
  EDU_OFFERS.forEach(plan => {
    const card = el('article', undefined, 'home-edu-paid-card'); card.dataset.plan = plan.id;
    card.append(el('h3', text(plan.name.tr, plan.name.en)), el('div', '$' + plan.usd, 'home-edu-price-small'),
      el('p', text(plan.id === 'mentorship' ? '25K ve üzeri Breakout / Propr hesabıyla' : '50K ve üzeri Breakout / Propr hesabıyla', plan.id === 'mentorship' ? '25K or above Breakout / Propr account' : '50K or above Breakout / Propr account')),
      el('button', text('Programı incele →', 'Programme review →'), 'btn-solid home-edu-cta'));
    card.dataset.eduPlan = plan.id;
    card.querySelector('.home-edu-cta').onclick = e => {
      e.preventDefault(); window.showPage('eduplans');
      // Show Breakout/Propr selection
      const existing = document.querySelector('.home-edu-route-selector');
      if (existing) return;
      const selector = el('div', undefined, 'home-edu-route-selector');
      selector.innerHTML = `
        <h3>${plan.id === 'mentorship' ? 'Mentorship ($100)' : 'Personal Coaching ($350)'} — Seçenekler</h3>
        <p>${plan.id === 'mentorship' ? '25K+ Breakout/Propr ile giriş' : '50K+ Breakout/Propr ile giriş'}</p>
        <div class="home-edu-route-options">
          <button data-route="breakout" class="btn">${text('Breakout alımı bildir', 'Submit Breakout purchase')}</button>
          <button data-route="propr" class="btn">${text('Propr alımı bildir', 'Submit Propr purchase')}</button>
          <button data-route="cash" class="btn-solid">${text('Ücretle katıl', 'Join by payment')}</button>
        </div>
        <small>${text('Partner kodu: ALFA', 'Partner code: ALFA')}</small>
        <small class="home-edu-eligibility">${text(plan.id === 'mentorship' ? 'Mentorship için 25K+, coaching için 50K+ hesap büyüklüğü gerekir.' : 'Coaching için 50K+ hesap büyüklüğü gerekir.', plan.id === 'mentorship' ? 'Mentorship requires 25K+ and coaching 50K+ account size.' : '')}</small>
        <small class="home-edu-disclaimer">${text('Alım, referans ve eğitim uygunluğu manuel incelenir; form göndermek veya işlem kimliği paylaşmak erişimi otomatik açmaz. Hesap büyüklüğü satın alma ücreti değildir. Prop işlem/değerlendirme kuralları firmaya aittir; kazanç guarantee edilmez.', plan.id === 'mentorship' ? 'Purchase, referral and training eligibility are manually reviewed. Submitting an application or transaction ID does not automatically unlock access. Account size is not the purchase price. Provider rules apply; no profit guarantee.' : '')}</small>
        <button class="btn" data-close>${text('Kapat', 'Close')}</button>
      `;
      root.appendChild(selector);
      selector.querySelector('[data-close]').onclick = e => { selector.remove(); };
      document.addEventListener('click', (e) => { if (!selector.contains(e.target)) selector.remove(); });
    };
    paidGrid.appendChild(card);
  });
  paid.appendChild(paidGrid);
  // 4. Curriculum accordion, student reviews, FAQ already in eduplans-root via renderEducation()
  // 5. Remove from main entry: table of contents, representative stock photos, repeated package comparisons,
  //    participation opportunities, large partner cards, long payment explanations, scrolling partner ads
  //    (Now only accessible via ?page=eduplans)
  // Actions: free videos link and programme review link
  const actions = el('div', undefined, 'eduplans-actions');
  actions.append(courseLink(text('Ücretsiz videolara git →', 'Free videos →')), link(text('Programı ve katılımı incele →', 'Programme & enrollment →'), '?page=eduplans'),
    link(text('İşlem kanalı →', 'Trading channel →'), '?page=alfatrading'));
  root.appendChild(actions);
}
function render() { renderEducation(); renderHome(); }
new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
render();