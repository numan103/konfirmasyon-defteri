import { EDU_OFFERS } from './edu-plans-model.mjs?v=7';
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
function courseLink(label, subject) {
  const node = link(label, '?page=egitim');
  if (subject) node.dataset.freeCourse = subject;
  node.onclick = event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); window.showPage('egitim');
    if (subject) window.eduOpenFreeTopic?.(subject);
  };
  return node;
}
function section(id, title, cls = '') {
  const node = el('section', undefined, cls); node.id = id;
  node.appendChild(el('h2', title)); return node;
}
function renderEducation() {
  const root = document.getElementById('eduplans-root'); if (!root) return;
  root.replaceChildren(); root.classList.add('edu-simple');
  const hero = section('education-start', text('Öğren. Uygula. Birlikte geliştir.', 'Learn. Practise. Grow together.'), 'eduplans-hero');
  hero.firstElementChild.replaceWith(el('h1', text('Öğren. Uygula. Birlikte geliştir.', 'Learn. Practise. Grow together.')));
  hero.prepend(el('span', 'ALFA EDU', 'eduplans-kicker'));
  hero.append(el('p', text('Ücretsiz videolarla başla: teknik, temel, psikoloji ve onchain. İhtiyacına göre seç, izle ve grafikte uygula.', 'Start with free videos: technical, fundamental, psychology and onchain. Pick what you need, watch and apply it on the chart.'), 'eduplans-lead'));
  root.appendChild(hero);

  const free = section('education-free', text('Ücretsiz Eğitim', 'Free Education'), 'eduplans-free');
  free.append(el('p', text('Tüm kayıtlı üyeler için aynı ücretsiz erişim. Bu dersleri izlemek için eğitim paketi satın alman gerekmez.', 'The same free access for every registered member. No education purchase is required for these lessons.')));
  const topics = el('div', undefined, 'eduplans-free-topics');
  const marks = { teknik:'01', temel:'02', psikoloji:'03', onchain:'04' };
  for (const [id, tr, en, descTr, descEn] of [['teknik', 'Teknik Analiz', 'Technical Analysis', 'Grafik okuma, yapı ve seviyeler.', 'Chart reading, structure and levels.'], ['temel', 'Temel Analiz', 'Fundamental Analysis', 'Makro veri ve haber akışı.', 'Macro data and news flow.'],
    ['psikoloji', 'Trade Psikolojisi', 'Trading Psychology', 'Disiplin, risk ve karar kalitesi.', 'Discipline, risk and decision quality.'], ['onchain', 'Onchain Veriler', 'Onchain Data', 'Zincir verisiyle piyasa okuma.', 'Read the market through chain data.']]) {
    const a = courseLink('', id); a.className = 'edu-free-card';
    a.append(el('span', marks[id], 'edu-free-mark'), el('strong', text(tr, en), 'edu-free-title'), el('span', text(descTr, descEn), 'edu-free-desc'), el('span', text('Dersi aç →', 'Open lesson →'), 'edu-free-link'));
    topics.appendChild(a);
  }
  free.appendChild(topics); root.appendChild(free);

  const curriculum = section('education-curriculum', text('Eğitimin içindekileri', 'Training contents'), 'edu-curriculum');
  curriculum.appendChild(el('p', text('Teknik temelden işlem planına; gönderdiğimiz eğitim programı tek bakışta.', 'From technical foundations to a trading plan: the programme at a glance.')));
  const subjects = el('div', undefined, 'edu-curriculum-accordion');
  CURRICULUM.forEach((subject, i) => {
    const item = el('details', undefined, 'edu-acc-item');
    if (i === 0) item.open = true;
    const summary = el('summary', undefined, 'edu-acc-summary');
    summary.append(el('span', String(i + 1).padStart(2, '0'), 'edu-acc-num'), el('span', text(subject.tr, subject.en), 'edu-acc-title'), el('span', '+', 'edu-acc-icon'));
    item.appendChild(summary);
    const list = el('ul', undefined, 'edu-acc-body'); subject.items.forEach(([tr, en]) => list.appendChild(el('li', text(tr, en))));
    item.appendChild(list); subjects.appendChild(item);
  });
  curriculum.appendChild(subjects); root.appendChild(curriculum);

  const paid = section('education-paid', text('Birlikte ilerlemek için Mentorship', 'Grow together with Mentorship'));
  paid.appendChild(el('p', text('Eğitim temelde ücretsiz: yukarıdaki derslere herkes açık. Mentorship, bu temelin üzerine düzenli canlı yayın ve işlem kontrolü ekler. Katılımın ana yolu Breakout hesabıdır; ücret, buna güç yetiremeyenler için ikincil bir alternatiftir.', 'Education is free at its core: the lessons above are open to everyone. Mentorship adds a regular live session and trade reviews on top. Joining primarily happens through a Breakout account; the fee is a secondary alternative for those who cannot afford one.')));
  const grid = el('div', undefined, 'eduplans-grid');
  EDU_OFFERS.forEach(plan => {
    const card = el('article', undefined, 'eduplan featured'); card.dataset.plan = plan.id;
    card.append(el('span', text('Grup programı', 'Group programme'), 'eduplan-tag'),
      el('h3', text(plan.name.tr, plan.name.en)),
      el('div', (plan.minimumAccount / 1000) + text('K+ Breakout hesabıyla ücretsiz katıl', 'K+ Breakout account — join free'), 'eduplan-breakout'),
      el('div', '$' + plan.usd, 'eduplan-price'),
      el('p', text('veya ', 'or ') + (plan.minimumAccount / 1000) + text('K+ Breakout / Propr hesabı', 'K+ Breakout / Propr account'), 'eduplan-account'),
      el('p', text('Düzenli grup ritmi ve toplulukla birlikte ilerlemek isteyenler için.', 'For traders who want a steady group rhythm and community.'), 'eduplan-audience'),
      el('h4', text('Neler dahil?', 'What is included?')));
    const benefits = [text('30 video eğitim dersi', '30 video lessons'), text('Haftada 1 canlı yayın · 1 ay boyunca 4 canlı grup dersi', 'Weekly live session · four live group sessions over one month'), text('İşlem kontrolü: kendi işlemlerinin düzenli gözden geçirilmesi', 'Trade reviews: a regular check of your own trades'), text('Canlı analiz, uygulama ve soru-cevap', 'Live analysis, practice and Q&A'), text('İşlem grubuna katılım', 'Trading group participation')];
    const list = el('ul'); benefits.forEach(benefit => list.appendChild(el('li', benefit))); card.appendChild(list);
    card.querySelector('.eduplan-price').insertAdjacentElement('afterend', el('p', text('Ücret, Breakout hesabına güç yetiremeyenler için ikincil alternatiftir; nakit tutar yukarıdadır.', 'The fee is a secondary alternative for those who cannot afford a Breakout account; the cash amount is above.'), 'eduplan-fee-note'));
    const cta = el('button', text('Programı incele →', 'Review programme →'), 'btn-solid eduplan-cta'); cta.type = 'button';
    cta.onclick = e => {
      e.preventDefault();
      const existing = document.querySelector('.eduplans-route-selector');
      if (existing) existing.remove();
      const size = plan.minimumAccount ? (plan.minimumAccount / 1000) + 'K+' : '';
      const selector = el('div', undefined, 'eduplans-route-selector');
      selector.setAttribute('role', 'region');
      selector.setAttribute('aria-label', text('Katılım seçenekleri', 'Enrollment options'));
      selector.append(
        el('span', 'ALFA EDU · ' + text('KATILIM', 'ENROLLMENT'), 'eduplans-kicker'),
        el('h3', text(plan.name.tr, plan.name.en) + ' · $' + plan.usd),
        el('p', text('Önce Breakout: ' + size + ' Breakout hesabıyla ücretsiz katılabilirsin. Alternatif olarak ' + size + ' Propr hesabını ya da $' + plan.usd + ' eğitim ücretini USDT / TRC20 ile ödeme yolunu seçebilirsin.',
          'Breakout first: join free with a ' + size + ' Breakout account. Alternatively, choose a ' + size + ' Propr account or pay the $' + plan.usd + ' fee in USDT / TRC20.'))
      );
      const options = el('div', undefined, 'eduplans-route-options');
      for (const [route, tr, en] of [
        ['breakout', 'Breakout alımı bildir', 'Submit Breakout purchase'],
        ['propr', 'Propr alımı bildir', 'Submit Propr purchase'],
        ['cash', 'Ücretle katıl · $' + plan.usd, 'Join by payment · $' + plan.usd],
      ]) {
        const action = el('button', text(tr, en), route === 'cash' ? 'btn solid' : 'btn');
        action.type = 'button';
        action.dataset.eduApply = plan.id;
        action.dataset.eduRoute = route;
        options.appendChild(action);
      }
      const close = el('button', text('Kapat', 'Close'), 'btn'); close.type = 'button';
      close.onclick = () => selector.remove();
      options.appendChild(close);
      options.addEventListener('click', event => {
        const action = event.target.closest?.('[data-edu-route]');
        if (action) setTimeout(() => selector.remove(), 0);
      });
      selector.appendChild(options);
      const notes = el('div', undefined, 'eduplans-route-notes');
      notes.append(
        el('p', text('Ücretle katılımda başvuru ekranındaki USDT / TRC20 adresini ve tutarı kontrol et; ödeme sonrası TXID’ni gönder. Cüzdan veya ağ bilgisi değişmedi.', 'For paid enrollment, check the USDT / TRC20 address and amount in the application and submit the TXID after payment.')),
        el('p', text('Breakout: ALFA referansıyla uygun ilk hesap alımı. Propr: traderahmet kodu ve partner bağlantısıyla uygun alım. Mentorship için 25K+ hesap büyüklüğü gerekir.', 'Breakout: a qualifying first purchase through ALFA. Propr: a qualifying purchase through traderahmet and the partner link. Mentorship requires a 25K+ account.')),
        el('p', text('Alım, referans ve eğitim uygunluğu manuel incelenir; form göndermek veya işlem kimliği paylaşmak erişimi otomatik açmaz. Hesap büyüklüğü satın alma ücreti değildir. Prop işlem/değerlendirme kuralları firmaya aittir; kazanç garantisi verilmez.', 'Purchase, referral and training eligibility are manually reviewed. Submitting an application or transaction ID does not automatically unlock access. Account size is not the purchase price. Provider rules apply; no profit guarantee.')),
        el('small', text('Önceden onaylanan eğitimlerin fiyatları ve ders hakları korunur. Partner bağlantılarından komisyon kazanabiliriz.', 'Previously approved prices and lesson allowances are preserved. We may earn referral commissions.'))
      );
      selector.appendChild(notes);
      const gridNode = card.closest('.eduplans-grid');
      if (gridNode) gridNode.insertAdjacentElement('afterend', selector); else root.appendChild(selector);
      selector.scrollIntoView({ block: 'nearest' });
    };
    card.appendChild(cta); grid.appendChild(card);
  });
  paid.appendChild(grid);



  const alumni = section('education-alumni', text('Eski öğrencilerden', 'From former students'));
  alumni.appendChild(el('p', text('Paylaşılan eski öğrenci mesajlarından kısa alıntılar. Kişisel deneyimlerdir; sonuç veya kazanç garantisi değildir.', 'Short excerpts from shared alumni messages. Individual experiences, not a guarantee of results or profits.')));
  const quotes = el('div', undefined, 'edu-alumni-grid');
  for (const [name, quote] of [
    ['Zeq', 'Sadece strateji değil düşünce tarzım da gelişti diyebilirim.'],
    ['Klaus', 'Son 2 ayda gerek psikoloji gerek sistem anlamında bir çok davranışımın değiştiğini fark ettim.'],
    ['Mehmet Emin', 'Bir diğer husus marketi anlamak yani bir nevi başka yönden algılamak.'],
  ]) {
    const card = el('figure'); card.lang = 'tr';
    card.append(el('blockquote', quote), el('figcaption', name)); quotes.appendChild(card);
  }
  alumni.appendChild(quotes);
  const originals = el('details'); originals.appendChild(el('summary', text('Orijinal öğrenci mesajlarını gör', 'View original student messages')));
  for (const [file, width, height] of [['edu-alumni-reviews-1.jpg', 2559, 1438], ['edu-alumni-reviews-2.png', 831, 379]]) {
    const image = el('img'); image.src = '/assets/' + file; image.alt = text('Paylaşılan eski öğrenci mesajlarının ekran görüntüsü', 'Screenshot of shared alumni messages');
    image.loading = 'lazy'; image.width = width; image.height = height;
    originals.appendChild(image);
  }
  alumni.appendChild(originals); root.appendChild(alumni);
  // Mentorship is the last stop: free education and curriculum come first.
  root.appendChild(paid);
}
function renderHome() {
  const root = document.getElementById('home-education-entry'); if (!root) return;
  root.replaceChildren();
  root.append(el('span', 'ALFA EDU', 'eduplans-kicker'), el('h2', text('Ücretsiz eğitimle başla.', 'Start with free education.')),
    el('p', text('Eğitim sayfasında ücretsiz videolar doğrudan izlenir; Breakout ve Mentorship içerikleri altta.', 'Free videos play directly on the education page; Breakout and Mentorship content follows below.')));
  const grid = el('div', undefined, 'home-education-grid');
  const mentorship = el('article');
  mentorship.append(el('h3', text('Breakout / Mentorship', 'Breakout / Mentorship')),
    el('p', text('25K+ Breakout / Propr hesabıyla ücretsiz katıl veya $100', 'Join free with a 25K+ Breakout / Propr account, or $100')),
    el('small', text('30 video + haftada 1 canlı yayın + işlem kontrolü', '30 videos + a weekly live session + trade reviews')));
  grid.appendChild(mentorship);
  const channel = el('article'); channel.id = 'home-trading-conditions';
  channel.append(el('h3', text('İşlem kanalına katıl', 'Join the trading channel')),
    el('p', text('Referansımızla OKX veya Bybit kaydı + aylık 400.000 USD üzeri işlem hacmi', 'OKX or Bybit signup through our referral + monthly trading volume above USD 400,000')),
    el('p', text('veya 10K Breakout / Propr hesap alımıyla kayıt.', 'or signup through a 10K Breakout / Propr account purchase.')),
    el('small', text('Referans, alım ve aylık hacim doğrulanır; koşulları görmek otomatik erişim sağlamaz.', 'Referral, purchase and monthly volume are verified; viewing conditions does not grant access.')));
  grid.appendChild(channel); root.appendChild(grid);
  const actions = el('div', undefined, 'eduplans-actions');
  const primary = courseLink(text('Eğitim sayfası (önerilen) →', 'Education page (recommended) →'));
  primary.className = 'btn primary';
  actions.append(primary, link(text('Programı ve katılımı incele →', 'Programme & enrollment →'), '?page=eduplans'),
    link(text('İşlem kanalı →', 'Trading channel →'), '?page=alfatrading'));
  root.appendChild(actions);
}
function render() { renderEducation(); renderHome(); }
new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
render();
