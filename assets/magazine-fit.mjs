const states = new WeakMap();
let timer;
const node = (tag, cls, text) => {
  const el = document.createElement(tag); if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text; return el;
};
function metaText(item) {
  let text = item.update ? 'GÜNCELLEME' : 'ANALİZ';
  if (item.publishedAt && Number.isFinite(Date.parse(item.publishedAt))) text += ' · ' + new Date(item.publishedAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}) + ' TSİ';
  return text;
}
function mount(page) {
  if (!page._magFitItems || !page.closest('#hmr-book,#mag-book')) return;
  if (!page.getClientRects().length || (page.checkVisibility && !page.checkVisibility({visibilityProperty:true}))) return;
  let state = states.get(page);
  if (!state) {
    const source = page.querySelector('.hmr-sec-flow');
    if (!source) return;
    source.classList.add('mag-fit-source');
    const frame = node('div','mag-fit-frame'), heading = node('div','mag-fit-heading');
    const meta = node('span','mag-fit-meta'), title = node('h3');
    heading.append(meta,title);
    const layout = node('div','mag-fit-layout'), image = node('img','mag-fit-image'), copy = node('div','mag-fit-copy');
    layout.append(image,copy); frame.append(heading,layout);
    const paging = node('div','mag-fit-paging'), prev = node('button','mag-fit-prev','← Önceki');
    const counter = node('span','mag-fit-counter'), next = node('button','mag-fit-next','Sonraki →');
    prev.type = next.type = 'button'; counter.setAttribute('aria-live','polite');
    paging.append(prev,counter,next); source.before(frame,paging); page.classList.add('mag-fit-ready');
    state = {frame,meta,title,layout,image,copy,paging,prev,next,counter,pages:[],index:0};
    states.set(page,state);
    prev.onclick = () => { state.index = Math.max(0,state.index-1); paint(page,state); };
    next.onclick = () => { state.index = Math.min(state.pages.length-1,state.index+1); paint(page,state); };
    paging.addEventListener('keydown',event=>{
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault(); event.stopPropagation();
      (event.key === 'ArrowRight' ? next : prev).click();
    });
    image.onclick = () => {
      const item = state.pages[state.index];
      window.magZoom?.(item.image,item.fullBody || item.body);
    };
  }
  if (state.width === innerWidth && state.height === innerHeight && state.pages.length) return;
  const book = page.closest('#hmr-book,#mag-book');
  const scope = book.id === 'hmr-book' ? document.getElementById('home-mag-reader') : book;
  const navbar = document.querySelector('.navbar');
  const navHeight = navbar ? Math.min(120,navbar.getBoundingClientRect().height) : 56;
  const editor = page.querySelector('.hmr-section-editor');
  const overhead = scope.getBoundingClientRect().height - state.frame.getBoundingClientRect().height -
    (editor ? editor.getBoundingClientRect().height + 14 : 0);
  const available = innerHeight - Math.max(48,navHeight) - 24;
  state.frame.style.height = Math.max(120,Math.min(740,available-overhead-4)) + 'px';
  const previous = state.pages[state.index];
  const pages = [];
  for (const item of page._magFitItems) {
    state.meta.textContent = metaText(item);
    state.title.textContent = item.title || 'Piyasa notu';
    state.layout.classList.toggle('no-image',!item.images?.length);
    state.image.hidden = !item.images?.length;
    const body = String(item.body || '');
    let start = 0;
    // Measure in the actual, bounded copy column. Never remove or shrink text.
    do {
      let low = 0, high = body.length-start;
      while (low < high) {
        const middle = Math.ceil((low+high)/2);
        state.copy.textContent = body.slice(start,start+middle);
        if (state.copy.scrollHeight <= state.copy.clientHeight) low = middle; else high = middle-1;
      }
      let count = low;
      if (count < body.length-start && count > 0) {
        const candidate = body.slice(start,start+count);
        const boundary = Math.max(candidate.lastIndexOf(' '),candidate.lastIndexOf('\n'));
        if (boundary > count*.55) count = boundary+1;
      }
      if (!count && body.length > start) count = 1;
      pages.push({...item,kind:'text',start,body:body.slice(start,start+count),fullBody:body,image:item.images?.[0] || ''});
      start += count;
    } while (start < body.length);
    (item.images || []).slice(1).forEach((image,i) => pages.push({...item,kind:'image',start:body.length,
      body:'Ek görsel ' + (i+2) + ' / ' + item.images.length,fullBody:body,image}));
  }
  state.pages = pages;
  state.index = previous ? Math.max(0,pages.findIndex(p=>p.id===previous.id&&p.kind===previous.kind&&
    (p.kind==='image'?p.image===previous.image:p.start<=previous.start&&p.start+p.body.length>previous.start))) : 0;
  state.width = innerWidth; state.height = innerHeight;
  page._magFitState = state;
  paint(page,state);
}
function paint(page,state) {
  const item = state.pages[state.index]; if (!item) return;
  state.meta.textContent = metaText(item);
  state.title.textContent = item.title || 'Piyasa notu'; state.title.title = state.title.textContent;
  state.copy.textContent = item.body;
  state.layout.classList.toggle('no-image',!item.image); state.image.hidden = !item.image;
  if (item.image) { state.image.src = item.image; state.image.alt = state.title.textContent + ' — analiz görseli'; }
  state.prev.disabled = state.index === 0; state.next.disabled = state.index === state.pages.length-1;
  state.counter.textContent = (state.index+1) + ' / ' + state.pages.length;
}
function refresh() {
  document.querySelectorAll('#hmr-stage > .hmr-section-page:not([hidden]),#mag-stage > .hmr-section-page:not([hidden])').forEach(mount);
}
window.AlfaMagazineFit = {refresh};
window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(refresh,120);});
new MutationObserver(()=>requestAnimationFrame(refresh)).observe(document.body,{attributes:true,attributeFilter:['class','data-page']});
document.fonts?.ready.then(()=>{
  document.querySelectorAll('.mag-fit-ready').forEach(page=>{const state=states.get(page);if(state)state.width=0;});
  refresh();
});
refresh();
