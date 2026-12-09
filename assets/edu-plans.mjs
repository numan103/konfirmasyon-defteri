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
  hero.append(el('p', text('Ücretsiz videolarla başla. Birlikte çalışmak istersen iki net seçenek var.', 'Start with free videos. Choose one of two clear options when you want guidance.'), 'eduplans-lead'));
  root.appendChild(hero);

  const free = section('education-free', text('Ücretsiz video kütüphanesi', 'Free video library'), 'eduplans-free');
  free.append(el('p', text('Yeni kayıt ve premium üyeler için aynı ücretsiz erişim. Bu dersleri izlemek için eğitim paketi satın alman gerekmez.', 'The same free access for new and premium members. No education purchase is required for these lessons.')));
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

  const paid = section('education-paid', text('Birlikte ilerlemek için iki seçenek', 'Two ways to learn together'));
  paid.appendChild(el('p', text('İkisi de aynı video programını içerir. Fark, birebir çalışma ve süredir.', 'Both include the same video programme. The difference is one-to-one work and duration.')));
  const grid = el('div', undefined, 'eduplans-grid');
  EDU_OFFERS.forEach(plan => {
    const coaching = plan.id === 'coaching';
    const card = el('article', undefined, 'eduplan' + (coaching ? ' featured' : '')); card.dataset.plan = plan.id;
    card.append(el('span', text(coaching ? 'Birebir program' : 'Grup programı', coaching ? 'One-to-one' : 'Group programme'), 'eduplan-tag'),
      el('h3', text(plan.name.tr, plan.name.en)), el('div', '$' + plan.usd, 'eduplan-price'),
      el('p', text('veya ', 'or ') + (plan.minimumAccount / 1000) + text('K+ Breakout / Propr hesabı', 'K+ Breakout / Propr account'), 'eduplan-account'),
      el('p', text(coaching ? 'Kendi işlemleri üzerinden birebir geri bildirim isteyenler için.' : 'Düzenli grup ritmi ve toplulukla birlikte ilerlemek isteyenler için.', coaching ? 'For traders who want one-to-one feedback on their own trades.' : 'For traders who want a steady group rhythm and community.'), 'eduplan-audience'),
      el('h4', text('Neler dahil?', 'What is included?')));
    const benefits = coaching
      ? [text('Mentorship içeriğinin tamamı', 'Everything in Mentorship'), text('2 ay boyunca haftada 2 birebir ders', 'Two private lessons weekly for two months'), text('Kişisel strateji, risk ve psikoloji çalışması', 'Personal strategy, risk and psychology work'), text('Kendi işlemlerinin birebir değerlendirilmesi', 'One-to-one review of your own trades')]
      : [text('Tam video eğitim programı', 'The full video programme'), text('1 ay boyunca 4 canlı grup dersi', 'Four live group sessions over one month'), text('Canlı analiz, uygulama ve soru-cevap', 'Live analysis, practice and Q&A'), text('İşlem grubuna katılım', 'Trading group participation')];
    const list = el('ul'); benefits.forEach(benefit => list.appendChild(el('li', benefit))); card.appendChild(list);
    if (coaching) card.appendChild(el('small', text('2 takvim ayı boyunca haftada 2 ders; görüşme günleri birlikte planlanır. Sabit bir toplam ders sayısı varsayılmaz.', 'Two sessions weekly over two calendar months; session dates are agreed together. No fixed total is assumed.')));
    card.querySelector('.eduplan-price').insertAdjacentElement('afterend', el('span', text(coaching ? 'Önerilen' : 'Temel', coaching ? 'Recommended' : 'Core'), 'eduplan-badge'));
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
        el('p', text(size + ' Breakout / Propr hesabıyla katılabilir veya $' + plan.usd + ' eğitim ücretini USDT / TRC20 ile ödeyebilirsin.',
          'Join through a ' + size + ' Breakout / Propr account or pay the $' + plan.usd + ' fee in USDT / TRC20.'))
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
        el('p', text('Breakout: ALFA referansıyla uygun ilk hesap alımı. Propr: traderahmet kodu ve partner bağlantısıyla uygun alım. Mentorship için 25K+, coaching için 50K+ hesap büyüklüğü gerekir.', 'Breakout: a qualifying first purchase through ALFA. Propr: a qualifying purchase through traderahmet and the partner link. Mentorship requires 25K+ and coaching 50K+ account size.')),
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
  const compare = el('div', undefined, 'edu-compare');
  compare.appendChild(el('h3', text('Fark tek bakışta', 'The difference at a glance')));
  const table = el('table');
  table.appendChild(el('caption', text('Mentorship ve Coaching karşılaştırması', 'Mentorship and Coaching comparison'), 'sr-only'));
  const thead = el('thead'), headRow = el('tr');
  headRow.append(el('th', ''), el('th', 'Mentorship · $100'), el('th', 'Coaching · $350'));
  thead.appendChild(headRow); table.appendChild(thead);
  const tbody = el('tbody');
  for (const [row, a, b] of [
    [text('Video eğitim', 'Video programme'), text('Dahil', 'Included'), text('Dahil', 'Included')],
    [text('Birebir ders', 'One-to-one lessons'), text('Yok', 'None'), text('Haftada 2 · 2 ay', '2 weekly · 2 months')],
    [text('Kişisel işlem değerlendirmesi', 'Personal trade review'), text('Yok', 'None'), text('Dahil', 'Included')],
    [text('Süre', 'Duration'), text('1 ay grup programı', '1-month group programme'), text('2 ay birebir program', '2-month one-to-one programme')],
    [text('Minimum hesap', 'Minimum account'), '25K+', '50K+'],
    [text('Odak', 'Focus'), text('Grup ritmi ve temel uygulama', 'Group rhythm and core practice'), text('Kişisel plan ve birebir geri bildirim', 'Personal plan and one-to-one feedback')],
  ]) {
    const tr = el('tr');
    const th = el('th', row); th.scope = 'row';
    const first = el('td', a); first.dataset.label = 'Mentorship';
    const second = el('td', b); second.dataset.label = 'Coaching';
    tr.append(th, first, second); tbody.appendChild(tr);
  }
  table.appendChild(tbody); compare.appendChild(table); paid.appendChild(compare);
  root.appendChild(paid);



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
}
function renderHome() {
  const root = document.getElementById('home-education-entry'); if (!root) return;
  root.replaceChildren();
  root.append(el('span', 'ALFA EDU', 'eduplans-kicker'), el('h2', text('Eğitimden uygulamaya.', 'From learning to practice.')),
    el('p', text('Ücretsiz videolarla başla; mentorship veya birebir çalışmayla sürecini geliştir.', 'Start with free videos, then develop your process through mentorship or personal coaching.')));
  const grid = el('div', undefined, 'home-education-grid');
  for (const plan of EDU_OFFERS) {
    const card = el('article'); card.append(el('h3', text(plan.name.tr, plan.name.en)),
      el('p', '$' + plan.usd + text(' veya ', ' or ') + plan.minimumAccount / 1000 + 'K+ Breakout / Propr'),
      el('small', plan.id === 'coaching' ? text('Mentorship’ın tamamı + 2 ay · haftada 2 birebir ders', 'All of Mentorship + 2 months · 2 private lessons weekly') : text('Video + 1 ay canlı grup + işlem grubu', 'Video + 1 month live group + trading group')));
    grid.appendChild(card);
  }
  const channel = el('article'); channel.id = 'home-trading-conditions';
  channel.append(el('h3', text('İşlem kanalına katıl', 'Join the trading channel')),
    el('p', text('Referansımızla OKX veya Bybit kaydı + aylık 400.000 USD üzeri işlem hacmi', 'OKX or Bybit signup through our referral + monthly trading volume above USD 400,000')),
    el('p', text('veya 10K Breakout / Propr hesap alımıyla kayıt.', 'or signup through a 10K Breakout / Propr account purchase.')),
    el('small', text('Referans, alım ve aylık hacim doğrulanır; koşulları görmek otomatik erişim sağlamaz.', 'Referral, purchase and monthly volume are verified; viewing conditions does not grant access.')));
  grid.appendChild(channel); root.appendChild(grid);
  const actions = el('div', undefined, 'eduplans-actions');
  actions.append(courseLink(text('Ücretsiz videolara git →', 'Free videos →')), link(text('Programı ve katılımı incele →', 'Programme & enrollment →'), '?page=eduplans'),
    link(text('İşlem kanalı →', 'Trading channel →'), '?page=alfatrading'));
  root.appendChild(actions);
}
function render() { renderEducation(); renderHome(); }
new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
render();
