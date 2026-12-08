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
  const toc = el('nav', undefined, 'edu-toc'); toc.setAttribute('aria-label', text('İçindekiler', 'Contents'));
  toc.appendChild(el('strong', text('İçindekiler', 'Contents')));
  for (const [id, tr, en] of [
    ['education-free', 'Ücretsiz videolar', 'Free videos'],
    ['education-curriculum', 'Neler öğreneceksin?', 'What will you learn?'],
    ['education-paid', 'Mentorship & Coaching', 'Mentorship & Coaching'],
    ['education-programme', 'Programdan kareler', 'Programme preview'],
    ['education-opportunities', 'Fırsatlar', 'Opportunities'],
    ['education-alumni', 'Öğrenci yorumları', 'Alumni reviews'],
    ['education-partners', 'Partnerler', 'Partners'],
    ['education-conditions', 'Nasıl katılırım?', 'How do I join?'],
  ]) {
    const anchor = link(text(tr, en), '#' + id);
    anchor.onclick = event => { event.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    toc.appendChild(anchor);
  }
  hero.appendChild(toc); root.appendChild(hero);

  const free = section('education-free', text('Ücretsiz video kütüphanesi', 'Free video library'), 'eduplans-free');
  free.append(el('p', text('Yeni kayıt ve premium üyeler için aynı ücretsiz erişim. Bu dersleri izlemek için eğitim paketi satın alman gerekmez.', 'The same free access for new and premium members. No education purchase is required for these lessons.')));
  const topics = el('div', undefined, 'eduplans-free-topics');
  for (const [id, tr, en] of [['teknik', 'Teknik Analiz', 'Technical Analysis'], ['temel', 'Temel Analiz', 'Fundamental Analysis'],
    ['psikoloji', 'Trade Psikolojisi', 'Trading Psychology'], ['onchain', 'Onchain Veriler', 'Onchain Data']]) topics.appendChild(courseLink(text(tr, en) + ' →', id));
  free.appendChild(topics); root.appendChild(free);

  const curriculum = section('education-curriculum', text('Eğitimin içindekileri', 'Training contents'), 'edu-curriculum');
  curriculum.appendChild(el('p', text('Teknik temelden işlem planına; gönderdiğimiz eğitim programı tek bakışta.', 'From technical foundations to a trading plan: the programme at a glance.')));
  const subjects = el('div', undefined, 'edu-curriculum-grid');
  CURRICULUM.forEach(subject => {
    const card = el('article'); card.appendChild(el('h3', text(subject.tr, subject.en)));
    const list = el('ul'); subject.items.forEach(([tr, en]) => list.appendChild(el('li', text(tr, en))));
    card.appendChild(list); subjects.appendChild(card);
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
    const buttons = el('div', undefined, 'eduplan-buttons');
    for (const [route, tr, en] of [['cash', 'Ücretle katıl', 'Join by payment'], ['breakout', 'Breakout alımını bildir', 'Submit Breakout purchase'], ['propr', 'Propr alımını bildir', 'Submit Propr purchase']]) {
      const button = el('button', text(tr, en), 'btn' + (route === 'cash' ? ' solid' : '')); button.type = 'button';
      button.dataset.eduApply = plan.id; button.dataset.eduRoute = route;
      button.dataset.anCta = 'education-checkout'; button.dataset.product = 'education'; button.dataset.plan = plan.id; button.dataset.route = route;
      buttons.appendChild(button);
    }
    card.appendChild(buttons); grid.appendChild(card);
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

  const programme = section('education-programme', text('Programdan kareler', 'Programme preview'));
  programme.appendChild(el('p', text('Temsili görsellerle çalışma alanları: analiz, uygulama ve psikoloji.', 'Illustrative images of our study areas: analysis, practice and psychology.')));
  const previews = el('div', undefined, 'edu-preview-grid');
  for (const [file, tr, en] of [
    ['edu-technical.jpg', 'Teknik analiz ve piyasa yapısı', 'Technical analysis and market structure'],
    ['edu-execution.jpg', 'İşlem planı ve risk yönetimi', 'Trade planning and risk management'],
    ['edu-psychology.jpg', 'Trade psikolojisi ve disiplin', 'Trading psychology and discipline'],
  ]) {
    const figure = el('figure'), image = el('img');
    image.src = '/assets/' + file; image.alt = text(tr, en); image.loading = 'lazy'; image.width = 640; image.height = 360;
    figure.append(image, el('figcaption', text(tr, en))); previews.appendChild(figure);
  }
  programme.appendChild(previews); root.appendChild(programme);

  const opportunities = section('education-opportunities', text('Katılım fırsatları', 'Enrollment opportunities'));
  const offers = el('ul', undefined, 'edu-opportunities');
  for (const [tr, en] of [
    ['Ücretsiz video kütüphanesiyle satın almadan başla.', 'Start with the free video library before buying.'],
    ['$100: video eğitim + 1 ay canlı grup mentorship.', '$100: video training + one month of live group mentorship.'],
    ['$350: Mentorship içeriği + 2 ay boyunca haftada 2 birebir ders.', '$350: Mentorship content + two private sessions weekly over two months.'],
    ['Uygun 25K+ Breakout / Propr alımıyla Mentorship; 50K+ alımla Coaching başvurusu.', 'Apply for Mentorship with a qualifying 25K+ Breakout / Propr purchase; Coaching with 50K+.'],
  ]) offers.appendChild(el('li', text(tr, en)));
  opportunities.append(offers, el('p', text('Partner kodu ve alım uygunluğu manuel doğrulanır. Hesap büyüklüğü ücret değildir; sağlayıcı kuralları geçerlidir.', 'Partner codes and purchase eligibility are manually verified. Account size is not a price; provider rules apply.')));
  root.appendChild(opportunities);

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

  const partners = section('education-partners', text('Partner hesabıyla katılım', 'Join with a partner account'), 'edu-partner-cards');
  const partnerGrid = el('div', undefined, 'edu-partner-grid');
  for (const [brand, image, code, href] of [
    ['Breakout', 'breakout-trader-ahmet.jpg', 'ALFA', 'https://www.breakoutprop.com/'],
    ['Propr', 'propr-trader-ahmet.jpg', 'traderahmet', 'https://app.propr.xyz/r/TRADERAHMET'],
  ]) {
    const card = el('article'); const poster = el('img'); poster.src = '/assets/partners/' + image; poster.alt = brand + ' × Trader Ahmet';
    poster.width = 320; poster.height = 180; poster.loading = 'lazy';
    card.append(poster, el('h3', brand), el('p', text('Kod: ', 'Code: ') + code),
      link(text('Hesap seçeneklerini gör ↗', 'See account options ↗'), href));
    partnerGrid.appendChild(card);
  }
  partners.appendChild(partnerGrid); root.appendChild(partners);

  const rules = section('education-conditions', text('Seç → Bildir → Onay bekle', 'Choose → Submit → Await review'), 'eduplans-rules');
  rules.append(el('p', text('Ücretle katılımda başvuru ekranındaki USDT / TRC20 adresini ve tutarı kontrol et; ödeme sonrası TXID’ni gönder. Cüzdan veya ağ bilgisi değişmedi.', 'For paid enrollment, check the USDT / TRC20 address and amount in the application and submit the TXID after payment.')),
    el('p', text('Breakout: ALFA referansıyla uygun ilk hesap alımı. Propr: traderahmet kodu ve partner bağlantısıyla uygun alım. Mentorship için 25K+, coaching için 50K+ hesap büyüklüğü gerekir.', 'Breakout: a qualifying first purchase through ALFA. Propr: a qualifying purchase through traderahmet and the partner link. Mentorship requires 25K+ and coaching 50K+ account size.')),
    el('p', text('Alım, referans ve eğitim uygunluğu manuel incelenir; form göndermek veya işlem kimliği paylaşmak erişimi otomatik açmaz. Hesap büyüklüğü satın alma ücreti değildir. Prop işlem/değerlendirme kuralları firmaya aittir; kazanç garantisi verilmez.', 'Purchase, referral and training eligibility are manually reviewed. Submitting an application or transaction ID does not automatically unlock access. Account size is not the purchase price. Provider rules apply; no profit guarantee.')),
    el('small', text('Önceden onaylanan eğitimlerin fiyatları ve ders hakları korunur. Partner bağlantılarından komisyon kazanabiliriz.', 'Previously approved prices and lesson allowances are preserved. We may earn referral commissions.')));
  root.appendChild(rules);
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
