// Alfa Dergi: doğrudan Edu, kaldırılmış takvim menüsü, video altı kart ve herkese açık haftalık bölüm.
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright'))));
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const base = arg('url') || 'http://127.0.0.1:4188';
const live = process.argv.includes('--live'); // canlı veride başlık/özet metinleri fixture'dan farklı olabilir
const result = { passed: false, roles: [], errors: [] };

async function session(label, access) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  let savedDoc = null;
  await page.exposeFunction('__magPersist', doc => { savedDoc = doc; });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.route('**/api/access**', route => route.fulfill({ json: access }));
  await page.route('**/api/edu-shared**', route => {
    if (new URL(route.request().url()).searchParams.get('kind') !== 'news') return route.fulfill({ json: { ok: true, data: null } });
    if (savedDoc) return route.fulfill({ json: { ok: true, data: savedDoc } });
    // The weekly reader only accepts current-week mentorship-magazine posts.
    const now = new Date().toISOString(), earlier = new Date(Date.now() - 60000).toISOString();
    return route.fulfill({ json: { ok: true, data: {
      issueNo: 1, rosterVer: 2, authorsSeeded: true,
      authors: [{ id: 'a1', name: 'Trader Ahmet', specialty: 'BTC & Gold', photo: '' }],
      entries: [
        { id: 'n1', title: 'Haftalık HTF Bias', body: 'BTC için haftalık HTF bias bullish.', type: '', relId: '', result: '', authorId: 'a1', category: 'Teknik Analiz', sourceKind: 'mentorship-magazine', sourceThread: 977, sourceMessageId: 946, publishedAt: now, images: ['/api/tg?magPhoto=tech_chart_file_id_456'], photoIds: ['tech_chart_file_id_456'] },
        { id: 'n2', title: 'Makro Analiz', body: 'DXY ve altın tarafında risk iştahı zayıf.', type: '', relId: '', result: '', authorId: 'a1', category: 'Haber', sourceKind: 'mentorship-magazine', sourceThread: 977, sourceMessageId: 945, publishedAt: earlier, images: ['/api/tg?magPhoto=news_photo_file_id_123'], photoIds: ['news_photo_file_id_123'] },
      ],
    } } });
  });
  await page.route('**/api/tg?magPhoto=**', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="1055" height="1491"><rect width="1055" height="1491" fill="#2962ff"/></svg>',
  }));
  try {
    await page.goto(base + '/?page=home');
    await page.waitForFunction(() => typeof applyTierUi === 'function' && document.getElementById('home-magazine-link'));
    await page.evaluate(() => { hideLanding(); showPage('home'); });
    if (access.admin) await page.evaluate(() => { siteIsAdmin = () => true; SITE.admin = true; applyTierUi(); });
    await page.locator('#home-magazine-link').waitFor({ state: 'visible' });
    const menu = await page.evaluate(() => ({
      calendarDesktop: !!document.getElementById('tab-calendar'),
      calendarMobile: !!document.querySelector('[data-mnav="calendar"]'),
      eduDesktop: document.getElementById('tab-eduplans')?.getAttribute('href'),
      eduMobile: document.querySelector('[data-mnav="eduplans"]')?.getAttribute('href'),
      eduDropdown: !!document.querySelector('.nav-drop .drop-btn[data-i18n="app.edu"]'),
      extraEdu: !!document.getElementById('tab-egitim') || !!document.getElementById('tab-strategies'),
    }));
    assert.deepEqual(menu, {
      calendarDesktop: false, calendarMobile: false,
      eduDesktop: '?page=eduplans', eduMobile: '?page=eduplans',
      eduDropdown: false, extraEdu: false,
    }, label + ' menu');
    // Admin chrome hides the public Edu nav item; its handler still has to
    // navigate, so exercise it directly instead of fighting the CSS.
    if (access.admin) await page.evaluate(() => document.getElementById('tab-eduplans').click());
    else await page.locator('#tab-eduplans').click();
    await page.waitForFunction(() => document.body.dataset.page === 'eduplans');
    await page.evaluate(() => showPage('home'));

    const card = page.locator('#home-magazine-link');
    assert.equal(await card.isVisible(), true, label + ' home magazine card');
    const videoTop = await page.locator('#home-member-video').evaluate(n => n.getBoundingClientRect().top).catch(() => -1);
    const cardTop = await card.evaluate(n => n.getBoundingClientRect().top);
    assert.ok(cardTop >= videoTop, label + ' card is below the video');

    const reader = page.locator('#home-mag-reader');
    assert.equal(await reader.isVisible(), true, label + ' embedded flipbook visible');
    await page.locator('#hmr-stage .mag-page').first().waitFor({state:'attached'});
    const embedded = await page.evaluate(() => {
      const s = document.getElementById('hmr-stage');
      return {
        pages: s.querySelectorAll('.mag-page').length,
        cover: s.querySelectorAll('.mag-cover3').length,
        toc: s.querySelectorAll('.mag-toc3').length,
        entries: s.querySelectorAll('.mag-entry').length,
        titles: [...s.querySelectorAll('.e-title')].map(n => n.textContent.trim()),
        body: s.querySelector('.e-body')?.textContent || '',
        week: document.getElementById('hmr-week')?.textContent || '',
        dots: document.querySelectorAll('#hmr-dots .mag-dot2').length,
        counter: document.getElementById('hmr-counter')?.textContent || '',
        selectedIndex: hmrIndex,
        tools: !!document.querySelector('#home-mag-reader #mag-tools'),
        editors: document.querySelectorAll('#hmr-stage input, #hmr-stage textarea').length,
        cards: document.querySelectorAll('#hmr-stage .hmr-card').length,
        readerLabel: document.getElementById('home-mag-reader')?.getAttribute('aria-label') || '',
        tocItems: [...s.querySelectorAll('.toc-item .tt')].map(n => n.childNodes[0]?.textContent?.trim() || n.textContent.trim()),
        editToggleVisible: (() => { const b = document.getElementById('hmr-edit-toggle'); return !!b && !b.hidden && getComputedStyle(b).display !== 'none'; })(),
      };
    });
    assert.equal(embedded.pages, 9, label + ' home magazine has cover + toc + 6 sections + outro');
    assert.equal(embedded.cover, 1, label + ' embedded cover page');
    assert.equal(embedded.toc, 1, label + ' embedded table of contents');
    assert.equal(embedded.entries, 6, label + ' 6 section pages');
    assert.ok(embedded.titles.length >= 6, label + ' section titles present');
    assert.match(embedded.week, /^Haftalık · /, label + ' embedded week label');
    assert.equal(embedded.dots, embedded.pages, label + ' one dot per flipbook page');
    assert.equal(embedded.counter,(embedded.selectedIndex+1)+' / '+embedded.pages,label+' selected section counter');
    if (label === 'new member') {
      await page.evaluate(() => {
        const i = [...document.querySelectorAll('#hmr-stage .mag-page')].findIndex(p => p.querySelector('.hmr-sec-item img'));
        hmrGoTo(i);
      });
      for (const width of [390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.waitForFunction(width=>document.querySelector('#hmr-stage .mag-page:not([hidden])')?._magFitState?.width===width,width);
        const photo = await page.evaluate(() => {
          const p = document.querySelectorAll('#hmr-stage .mag-page')[hmrIndex];
          const img = p.querySelector('.mag-fit-image:not([hidden])'), body = p.querySelector('.mag-fit-copy');
          const ir = img.getBoundingClientRect(), pr = p.getBoundingClientRect(), br = body.getBoundingClientRect();
          return { imageWidth:ir.width,pageWidth:pr.width,font:parseFloat(getComputedStyle(body).fontSize),bodyWidth: br.width, fit: getComputedStyle(img).objectFit,
            inside: ir.right <= pr.right + 1, overflow: p.scrollWidth > p.clientWidth + 1 };
        });
        assert.ok(photo.imageWidth>=100 && photo.font>=16,'fitted portrait and readable type at '+width+': '+JSON.stringify(photo));
        assert.ok(photo.bodyWidth >= 100 && photo.inside && !photo.overflow, 'text stays readable beside/above image at ' + width);
        assert.equal(photo.fit, 'contain', 'expanded photo is not cropped');
        if (arg('shots')) {
          await fs.mkdir(arg('shots'), { recursive: true });
          await page.locator('#home-mag-reader').screenshot({ path: path.join(arg('shots'), 'home-reader-' + width + '.png') });
        }
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.evaluate(() => hmrGoTo(0));
    }
    assert.equal(embedded.tools, false, label + ' embedded flipbook has no editor toolbar');
    assert.equal(embedded.editors, 0, label + ' no editor fields by default');
    assert.equal(embedded.cards, 0, label + ' no preview-like card strip');
    assert.match(embedded.readerLabel, /dergi/i, label + ' magazine label');
    const expectedToc = ['Makro analiz', 'Bitcoin, High Time Frame bias', 'Altcoinler, High Time Frame bias', 'Gold, High Time Frame bias', 'Forex piyasaları', 'Alfa Edu eğitim içerikleri'];
    expectedToc.forEach(name => assert.ok(embedded.tocItems.some(t => t.includes(name)), label + ' toc has ' + name));
    assert.equal(embedded.editToggleVisible, access.admin === true, label + ' admin edit toggle visibility');
    await page.evaluate(()=>hmrGoTo(0));
    await page.locator('#hmr-next').click();
    await page.waitForFunction(() => document.getElementById('hmr-counter').textContent.startsWith('2 /'), null, { timeout: 4000 });
    assert.equal(await page.locator('#hmr-stage .mag-page.turned').count(), 1, label + ' page turn applied');
    assert.equal(await page.locator('#hmr-dots .mag-dot2.on').count(), 1, label + ' one active dot');

    await card.click();
    await page.waitForFunction(() => document.body.dataset.page === 'news');

    await page.locator('#news-weekly-list .nw-card').first().waitFor();
    const weekly = await page.evaluate(() => ({
      count: document.querySelectorAll('#news-weekly-list .nw-card').length,
      titles: [...document.querySelectorAll('#news-weekly-list .nw-title')].map(n => n.textContent),
      excerpt: document.querySelector('#news-weekly-list .nw-excerpt')?.textContent || '',
      meta: document.querySelector('#news-weekly-list .nw-meta')?.textContent || '',
      toolsVisible: getComputedStyle(document.getElementById('mag-tools')).display !== 'none',
      stagePages: document.querySelectorAll('#mag-stage .mag-page').length,
      cats: [...document.querySelectorAll('#mag-stage .e-cat')].map(n => n.textContent),
      adminCatSelects: document.querySelectorAll('#mag-stage select.e-cat-in').length,
      previewSelects: document.querySelectorAll('#home-mag-reader select.e-cat-in').length,
      editorVisible: !document.getElementById('mag-editor').hidden && getComputedStyle(document.getElementById('mag-editor')).display !== 'none',
      editorFields: document.querySelectorAll('#mag-editor-list .e-title-in, #mag-editor-list textarea').length,
    }));
    assert.ok(weekly.count >= 1, label + ' weekly cards');
    assert.ok(weekly.titles.length === weekly.count && weekly.titles.every(t => t && t.trim()), label + ' weekly titles');
    assert.ok(weekly.excerpt.trim(), label + ' weekly excerpt');
    assert.match(weekly.meta, /^Haftalık · /, label + ' weekly label');
    if (!live) {
      // Local fixture: exact editorial copy is asserted; live Supabase data changes weekly.
      assert.equal(weekly.count, 2, label + ' fixture weekly card count');
      assert.ok(weekly.titles.includes('Haftalık HTF Bias'), label + ' fixture weekly bias title');
      assert.match(weekly.excerpt, /HTF bias bullish/, label + ' fixture weekly excerpt');
      assert.match(weekly.meta, /^Haftalık · \d{1,2} \w+/, label + ' fixture weekly label follows the current week');
      assert.doesNotMatch(weekly.meta, /1 Kasım/, label + ' stale seed week never leaks');
    }
    assert.equal(weekly.toolsVisible, access.admin === true, label + ' editor tools');
    assert.equal(weekly.editorVisible, access.admin === true, label + ' on-page editor visibility');
    assert.equal(weekly.editorFields > 0, access.admin === true, label + ' on-page editor fields are admin-only');
    assert.equal(weekly.previewSelects, 0, label + ' embedded reader never exposes category picker');
    assert.equal(weekly.stagePages, 9, label + ' section-based flipbook pages');

    const compact = await page.evaluate(() => {
      const card = document.querySelector('#news-weekly-list .nw-card');
      const thumb = card?.querySelector('.nw-thumb img');
      const copy = card?.querySelector('.nw-copy');
      const cr = card?.getBoundingClientRect(), tr = thumb?.getBoundingClientRect(), xr = copy?.getBoundingClientRect();
      return {
        thumb: !!thumb,
        sameRow: !!(tr && xr && Math.abs(tr.top - xr.top) < 48),
        insideCard: !!(tr && cr && tr.right <= cr.right + 1 && tr.bottom <= cr.bottom + 1),
        textVisible: !!(xr && xr.height > 20),
      };
    });
    assert.equal(compact.thumb, true, label + ' weekly card has a picture');
    assert.equal(compact.sameRow, true, label + ' picture and words sit on the same row');
    assert.equal(compact.insideCard, true, label + ' picture fits inside the card');
    assert.equal(compact.textVisible, true, label + ' card text is visible without scrolling');
    await page.locator('#news-weekly-list .nw-thumb img').first().click();
    assert.equal(await page.locator('#mag-zoom.open').count(), 1, label + ' picture click opens the enlarged detail');
    assert.match(await page.locator('#mag-zoom-cap').textContent(), /HTF bias/i, label + ' enlarged detail keeps the article text');
    await page.locator('#mag-zoom').click({ position: { x: 4, y: 4 } });
    assert.equal(await page.locator('#mag-zoom.open').count(), 0, label + ' enlarged detail closes');

    // The real flipbook section pages use .hmr-sec-item img, not the single entry renderer.
    const sectionTarget = await page.evaluate(() => {
      const pages = [...document.querySelectorAll('#mag-stage .mag-page')];
      const i = pages.findIndex(p => p.querySelector('.hmr-sec-item img'));
      if (i >= 0) magGoTo(i);
      return i;
    });
    assert.ok(sectionTarget >= 0, label + ' a section page carries a photo');
    await page.waitForTimeout(500);
    const sectionPhoto = await page.evaluate((idx) => {
      const p = [...document.querySelectorAll('#mag-stage .mag-page')][idx];
      const img = p?.querySelector('.mag-fit-image:not([hidden])');
      if (!img) return { exists: false };
      const cs = getComputedStyle(img);
      const pr = p.getBoundingClientRect(), ir = img.getBoundingClientRect();
      return {
        exists: true,
        maxHeight: cs.maxHeight,
        objectFit: cs.objectFit,
        heightRatio: pr ? ir.height / pr.height : 0,
        widthRatio: pr ? ir.width / pr.width : 0,
        inside: ir.right <= pr.right + 1 && ir.bottom <= pr.bottom + 1,
      };
    }, sectionTarget);
    assert.equal(sectionPhoto.exists, true, label + ' section photo is rendered');
    assert.equal(sectionPhoto.maxHeight, '100%', label + ' section photo stays inside its screen panel');
    assert.equal(sectionPhoto.objectFit, 'contain', label + ' section photo keeps its aspect ratio');
    assert.ok(sectionPhoto.heightRatio >= 0.1, label + ' section photo is readable, not a thumbnail');
    assert.ok(sectionPhoto.widthRatio >= 0.2, label + ' portrait photo shares the screen with its text');
    assert.equal(sectionPhoto.inside, true, label + ' section photo fits inside the flipbook page');
    await page.locator('#mag-stage .mag-page').nth(sectionTarget).locator('.mag-fit-image').click();
    assert.equal(await page.locator('#mag-zoom.open').count(), 1, label + ' section photo opens the enlarged detail');
    assert.ok((await page.locator('#mag-zoom-cap').textContent() || '').trim().length > 0, label + ' enlarged detail keeps the section text');
    await page.locator('#mag-zoom').click({ position: { x: 4, y: 4 } });
    assert.equal(await page.locator('#mag-zoom.open').count(), 0, label + ' section enlarged detail closes');

    if (access.admin) {
      // Anonymous persistence fixture: no real login, credentials or production writes.
      await page.evaluate(async () => {
        window.__magFixture = { error: false, data: structuredClone(magData) };
        AUTH.user = { id: 'anonymous-admin-fixture' };
        const emptyQuery = new Proxy(function () {}, { get: (_, key) => key === 'then'
          ? resolve => resolve({ data: null, error: null }) : () => emptyQuery });
        AUTH.client = { from: table => table !== 'alfanews' ? emptyQuery : ({
          async upsert(row) {
            if (row.id !== 1) return { error: null };
            if (window.__magFixture.error) return { error: { message: 'RLS denied fixture' } };
            window.__magFixture.data = structuredClone(row.data);
            await window.__magPersist(row.data);
            return { error: null };
          },
          select() { return { eq() { return { async maybeSingle() {
            return { data: { data: structuredClone(window.__magFixture.data) }, error: null };
          } }; } }; },
        }) };
        if (window.AlfaSharedDocuments) window.AlfaSharedDocuments.invalidate(AUTH.user.id, 1);
        await loadNews();
        magData.entries.push({ id: 'archived-fixture', title: 'Arşiv yazısı', body: 'Korunacak eski yazı', images: [],
          sourceKind: 'mentorship-magazine', sourceThread: 977, publishedAt: '2020-01-01T00:00:00Z' });
        renderNews();
      });
      assert.equal(await page.locator('#mag-editor [data-entry-id="archived-fixture"]').count(), 1,
        'archived document survives rendering and is editable');
      await page.locator('#mag-editor-add').click();
      await page.waitForFunction(() => document.querySelectorAll('#news-weekly-list .nw-card').length === 3, null, { timeout: 4000 });
      const added = await page.evaluate(() => [...document.querySelectorAll('#news-weekly-list .nw-card .nw-title')].some(n => n.textContent === 'Başlıksız analiz'));
      assert.equal(added, true, label + ' a hand-added entry appears in the weekly magazine');
      const addedId = await page.evaluate(() => {
        const en = magData.entries.find(e => e && e.sourceKind === 'manual' && !e.title);
        return en ? String(en.id) : null;
      });
      assert.ok(addedId, label + ' the added article has a stable editor id');
      const cardSel = '#mag-editor-list .mag-editor-card[data-entry-id="' + addedId + '"]';
      const entrySel = cardSel + ' .mag-entry';

      const editor = await page.evaluate(sel => ({
        count: document.querySelectorAll('#mag-editor-list .mag-entry').length,
        titles: document.querySelector(sel).querySelectorAll('.e-title-in').length,
        bodies: document.querySelector(sel).querySelectorAll('textarea').length,
        drops: document.querySelector(sel).querySelectorAll('.e-dz').length,
        deletes: document.querySelector(sel).querySelectorAll('.e-tools .del').length,
        updateButtons: document.querySelector(sel).querySelectorAll('.e-upd-add').length,
      }), entrySel);
      assert.ok(editor.count >= 3, label + ' on-page editor lists the weekly articles');
      assert.ok(editor.titles > 0 && editor.bodies > 0 && editor.drops > 0 && editor.deletes > 0,
        label + ' on-page editor exposes title, body, image dropzone and delete');
      assert.ok(editor.updateButtons > 0, label + ' on-page editor exposes midweek update');

      await page.evaluate(sel => {
        const title = document.querySelector(sel + ' .e-title-in');
        title.value = 'El ile düzenlendi';
        title.dispatchEvent(new Event('input', { bubbles: true }));
        const body = document.querySelector(sel + ' textarea');
        body.value = 'Hafta ortası notu';
        body.dispatchEvent(new Event('input', { bubbles: true }));
      }, entrySel);
      await page.waitForFunction(id => {
        const en = magData.entries.find(e => e && String(e.id) === id);
        return !!en && en.title === 'El ile düzenlendi' && en.body === 'Hafta ortası notu';
      }, addedId, { timeout: 4000 });
      assert.equal(await page.locator(entrySel + ' .e-title-in').inputValue(), 'El ile düzenlendi',
        label + ' title edits persist in the article record');

      await page.evaluate(sel => document.querySelector(sel + ' .e-upd-add').click(), entrySel);
      await page.waitForFunction(sel => document.querySelectorAll(sel + ' .e-upd.ed').length === 1, entrySel, { timeout: 4000 });
      assert.equal(await page.locator(entrySel + ' .e-upd.ed .e-title-in').count(), 1,
        label + ' midweek update can be edited on the magazine page');

      await page.evaluate(sel => {
        const dz = document.querySelector(sel + ' .e-dz');
        const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
        const file = new File([png], 'paste.png', { type: 'image/png' });
        const data = new DataTransfer();
        data.items.add(file);
        dz.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, entrySel);
      await page.waitForFunction(id => {
        const entry = magData.entries.find(e => e && String(e.id) === id);
        return !!entry && (entry.images || []).some(src => src.startsWith('data:image/png;base64,'));
      }, addedId, { timeout: 4000 });
      assert.ok(await page.locator(entrySel + ' .e-imgwrap').count() > 0,
        label + ' Ctrl+V pasted image is attached to the article');

      const [upload] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.locator(entrySel + ' .e-upload').click(),
      ]);
      await upload.setFiles({ name: 'chart.svg.png', mimeType: 'image/png',
        buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
      await page.waitForFunction(id => magData.entries.find(e => e.id === id)?.images.length === 2, addedId);
      const compressed = await page.evaluate(async () => {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1200;
        const ctx = canvas.getContext('2d'), image = ctx.createImageData(1200, 1200);
        let seed = 42;
        for (let i = 0; i < image.data.length; i += 4) {
          for (let j = 0; j < 3; j++) { seed = (seed * 1664525 + 1013904223) >>> 0; image.data[i + j] = seed >>> 24; }
          image.data[i + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        const encoded = await magReadImage(new File([blob], 'large-chart.png', { type: 'image/png' }));
        const img = new Image(); img.src = encoded; await img.decode();
        return { original: blob.size, encoded: encoded.length, width: img.width };
      });
      assert.ok(compressed.original > 500000 && compressed.encoded <= 500000 && compressed.width > 500,
        'large charts are decodable and fit the public projection without silent truncation');
      await page.locator('#mag-editor-save').click();
      await page.waitForFunction(() => document.getElementById('mag-save-status').dataset.state === 'saved');
      await page.evaluate(async () => {
        if (window.AlfaSharedDocuments) window.AlfaSharedDocuments.invalidate(AUTH.user.id, 1);
        await loadNews(); renderNews();
      });
      assert.equal(await page.evaluate(id => !!magData.entries.find(e => e.id === id), addedId), true,
        'saved article exists after loading server data');
      assert.equal(await page.evaluate(() => !document.getElementById('mag-editor').hidden), true,
        'admin editor remains visible after read-back');
      assert.equal(await page.locator(entrySel + ' > .mag-inner > .mag-pad > .e-spread > .e-col-main > .e-title-in').count(), 1,
        'saved article remains an editable card after read-back');
      assert.equal(await page.locator(entrySel + ' > .mag-inner > .mag-pad > .e-spread > .e-col-main > .e-title-in').inputValue(), 'El ile düzenlendi',
        'server fixture read-back restores edited title after reload');
      assert.equal(await page.locator(entrySel + ' .e-imgwrap').count(), 2, 'uploaded images survive reload');
      assert.equal(await page.locator(entrySel + ' .e-upd.ed').count(), 1, 'update survives reload');
      assert.ok(await page.evaluate(() => window.__magFixture.data.entries.some(e => e.id === 'archived-fixture')),
        'saving a new article does not delete the archive');
      await page.evaluate(() => { window.__magFixture.error = true; });
      await page.locator('#mag-editor-save').click();
      await page.waitForFunction(() => document.getElementById('mag-save-status').dataset.state === 'error');
      assert.match(await page.locator('#mag-save-status').textContent(), /kaydedilemedi/);
      await page.evaluate(() => { window.__magFixture.error = false; });
      await page.locator('#mag-editor-save').click();
      await page.waitForFunction(() => document.getElementById('mag-save-status').dataset.state === 'saved');

      for (const width of [390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const theme of ['light', 'dark']) {
          await page.evaluate(theme => {
            document.documentElement.setAttribute('data-theme', theme);
            document.body.setAttribute('data-theme', theme);
          }, theme);
          const size = await page.locator('#mag-editor').evaluate(el => ({
            client: el.clientWidth, scroll: el.scrollWidth,
          }));
          assert.ok(size.scroll <= size.client + 1, 'editor has no horizontal overflow at ' + width + ' ' + theme);
          if (arg('shots')) {
            await fs.mkdir(arg('shots'), { recursive: true });
            await page.locator('#mag-editor').screenshot({ path: path.join(arg('shots'), 'editor-' + width + '-' + theme + '.png') });
          }
        }
      }

      await page.evaluate(sel => document.querySelector(sel + ' .e-upd.ed .e-tools .del').click(), entrySel);
      await page.waitForFunction(sel => document.querySelectorAll(sel + ' .e-upd.ed').length === 0, entrySel, { timeout: 4000 });
      const cardsBeforeDelete = await page.locator('#news-weekly-list .nw-card').count();
      await page.evaluate(sel => document.querySelector(sel + ' .e-tools .del').click(), entrySel);
      await page.waitForFunction(count => document.querySelectorAll('#news-weekly-list .nw-card').length < count,
        cardsBeforeDelete, { timeout: 4000 });

      await page.evaluate(() => showPage('home'));
      await page.locator('#hmr-edit-toggle').click();
      assert.equal(await page.evaluate(() => currentPage), 'home', 'editing never navigates away from home');
      await page.locator('#home-mag-editor-slot #mag-editor').waitFor({ state: 'visible' });
      assert.equal(await page.evaluate(() => magDocumentLoaded), true, 'home edit loads the full writable document');
      assert.ok(await page.locator('#home-mag-editor-slot [data-entry-id="archived-fixture"]').count(),
        'home editing preserves the archive');
      await page.locator('#home-mag-editor-slot #mag-editor-add').click();
      const homeId = await page.evaluate(() => magData.entries.find(e => e.sourceKind === 'manual' && !e.title).id);
      const homeCard = page.locator('#home-mag-editor-slot [data-entry-id="' + homeId + '"]');
      await homeCard.locator('.e-title-in').fill('PEPEUSDT haftalık analiz');
      await homeCard.locator('textarea').fill('BTC hareketine rağmen likidite seviyesi korunuyor.');
      await homeCard.locator('.e-section-in').selectOption('alt');
      await page.locator('#mag-editor-save').click();
      await page.waitForFunction(() => document.getElementById('mag-save-status').dataset.state === 'saved');
      assert.equal(savedDoc.entries.find(e => e.id === homeId).section, 'alt', 'section choice is persisted');
      await page.waitForFunction(() => document.querySelectorAll('#hmr-stage .mag-page')[4]?.textContent.includes('BTC hareketine rağmen'));
      assert.equal(await page.evaluate(() => document.querySelectorAll('#hmr-stage .mag-page')[2]?.textContent.includes('BTC hareketine rağmen')), false,
        'PEPE article is in altcoin section, not macro');
      await page.evaluate(async () => {
        if (window.AlfaSharedDocuments) window.AlfaSharedDocuments.invalidate(AUTH.user.id, 1);
        await loadNews({ editor: true }); renderNews();
      });
      assert.equal(await page.locator('#home-mag-editor-slot .e-section-in').last().inputValue(), 'alt',
        'home reload preserves the selected section');
      await page.locator('#mag-editor-preview').click();
      assert.equal(await page.locator('#home-mag-editor-slot #mag-editor').isVisible(), false, 'home preview hides the editor');
      assert.equal(await page.evaluate(() => currentPage), 'home');
      await page.locator('#hmr-edit-toggle').click();
      assert.equal(await page.locator('#home-mag-editor-slot #mag-editor').isVisible(), true, 'home editor can reopen');
      for (const width of [390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.equal(await page.locator('#home-mag-editor-slot #mag-editor').evaluate(el => el.scrollWidth > el.clientWidth + 1), false,
          'home editor has no horizontal overflow at ' + width);
      }
      await page.evaluate(() => showPage('news'));
      await page.waitForFunction(() => document.getElementById('mag-editor').parentElement.id === 'news-mag-editor-slot');
    }

    // The weekly card sits under the sticky navbar at this scroll position;
    // trigger its own handler rather than testing navbar hit-testing here.
    await page.evaluate(() => document.querySelector('#news-weekly-list .nw-open').click());
    assert.match(await page.locator('#mag-counter').textContent(), /^\d+ \/ \d+/, label + ' weekly card opens a flipbook page');
    assert.deepEqual(errors, [], label + ' page errors');
    result.roles.push({ label, menu, weekly: { count: weekly.count, toolsVisible: weekly.toolsVisible } });
  } finally { await page.close(); }
}

try {
  await session('new member', { ok: true, admin: false, tier: 'free', status: 'none' });
  await session('premium', { ok: true, admin: false, tier: 'ref', status: 'verified' });
  await session('admin', { ok: true, admin: true, tier: 'free', status: 'none' });
  result.passed = true;
  console.log(JSON.stringify(result));
} catch (error) {
  result.error = error.stack || error.message;
  console.log(JSON.stringify(result));
  process.exitCode = 1;
} finally { await browser.close(); }
