// Synthetic identities/traffic only. Never use a real account or payment.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const origin = arg('url') || 'http://127.0.0.1:4199';
const { chromium } = await import(pathToFileURL(arg('playwright') ||
  'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('**/api/**', route => route.fulfill({ json: { ok: true, admin: false, tier: 'free',
  data: null, rows: [], records: [], entries: [], applications: [], episode: null,
  summary: { count: 0, netR: 0, wins: 0, losses: 0, flat: 0, series: [] } } }));
fs.mkdirSync('.qa-reports/member-education', { recursive: true });
try {
  await page.goto(origin + '/?page=eduplans');
  await page.locator('#eduplans-root .eduplan').first().waitFor();
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const role of ['owner', 'admin', 'guest', 'free', 'ref']) {
      await page.evaluate(role => {
        AUTH.user = role === 'guest' ? null : { id: 'education-role-' + role, email: role + '@example.test' };
        SITE.admin = ['owner', 'admin'].includes(role); SITE.tier = role === 'guest' ? 'free' : role; SITE.loaded = true;
        siteIsAdmin = () => !!SITE.admin;
        siteIsOwner = () => AUTH.user?.id === 'education-role-owner';
        hideLanding(); showLanding = () => {}; applyTierUi(); showPage('eduplans', true);
      }, role);
      const state = await page.evaluate(() => ({
        adminHidden: document.getElementById('nav-admin-menu').hidden,
        extrasHidden: document.getElementById('tab-ek').style.display === 'none',
        mobileExtrasHidden: document.querySelector('[data-mnav="ek"]').style.display === 'none',
        mobileAdminLinks: ['edustudio', 'analitik', 'erisim'].map(name =>
          document.querySelector(`[data-mnav="${name}"]`).style.display === 'none'),
        lessonGate: siteCanOpen('edustudio'),
      }));
      const admin = ['owner', 'admin'].includes(role);
      assert.equal(state.adminHidden, !admin, `${width}/${role}: admin menu must be admin-only`);
      assert.equal(state.extrasHidden, role !== 'owner', `${width}/${role}: Extras is owner-only`);
      assert.equal(state.mobileExtrasHidden, role !== 'owner');
      assert.deepEqual(state.mobileAdminLinks, [!admin, !admin, !admin]);
      assert.equal(state.lessonGate, admin, 'navigation changes do not grant studio access');
      for (const theme of ['light', 'dark']) {
        await page.evaluate(theme => {
          document.documentElement.setAttribute('data-theme', theme);
          getComputedStyle(document.querySelector('.eduplans-hero')).backgroundColor;
          for (const animation of document.getAnimations()) {
            if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
          }
        }, theme);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}/${role}/${theme}: overflow`);
        const colors = await page.evaluate(() => {
          const lum = css => {
            const rgb = css.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => {
              const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
            });
            return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
          };
          const contrast = (fg, bg) => (Math.max(lum(fg), lum(bg)) + .05) / (Math.min(lum(fg), lum(bg)) + .05);
          const hero = getComputedStyle(document.querySelector('.eduplans-hero'));
          const lead = getComputedStyle(document.querySelector('.eduplans-lead'));
          const rules = getComputedStyle(document.querySelector('.eduplans-rule-card'));
          const rule = getComputedStyle(document.querySelector('.eduplans-rule-card li'));
          const cta = getComputedStyle(document.querySelector('.eduplans-actions .btn.solid'));
          return { heroLum: lum(hero.backgroundColor), heroContrast: contrast(lead.color, hero.backgroundColor),
            rulesContrast: contrast(rule.color, rules.backgroundColor), ctaContrast: contrast(cta.color, cta.backgroundColor),
            foreground: lead.color, background: hero.backgroundColor };
        });
        assert.ok(theme === 'light' ? colors.heroLum > .5 : colors.heroLum < .15, `${theme}: real theme surfaces`);
        assert.ok(colors.heroContrast >= 4.5, `${theme}: hero contrast ${JSON.stringify(colors)}`);
        assert.ok(colors.rulesContrast >= 4.5, `${theme}: conditions contrast ${colors.rulesContrast}`);
        assert.ok(colors.ctaContrast >= 4.5, `${theme}: enrollment CTA contrast ${colors.ctaContrast}`);
        if (role === 'ref') await page.screenshot({ path: `.qa-reports/member-education/education-${width}-${theme}.png` });
      }
    }
    await page.screenshot({ path: `.qa-reports/member-education/education-${width}.png` });
  }
  assert.equal(await page.locator('#tab-eduplans span').innerText(), 'Eğitim');
  const paid = page.locator('#education-paid-rules'), breakout = page.locator('#education-breakout-rules');
  assert.equal(await paid.isVisible(), true);
  assert.equal(await breakout.isVisible(), true);
  assert.match(await paid.innerText(), /USDT.*TRC20/s);
  assert.match(await paid.innerText(), /TXID/);
  assert.match(await paid.innerText(), /onay/i);
  assert.match(await breakout.innerText(), /ALFA/);
  assert.match(await breakout.innerText(), /ilk kayıt/);
  assert.match(await breakout.innerText(), /10K Classic.*25K Classic.*50K Classic/s);
  assert.match(await breakout.innerText(), /100K Classic.*4/s);
  assert.match(await page.locator('.eduplans-disclosure').innerText(), /hesap satın alma ücreti değildir/);
  assert.equal(await page.locator('.eduplan').count(), 3);
  assert.deepEqual(await page.locator('.eduplan-price').allTextContents(), ['$50', '$99', '$250']);
  assert.equal(await page.locator('.eduplan button[data-edu-route="cash"]').count(), 3);
  assert.equal(await page.locator('.eduplan button[data-edu-route="breakout"]').count(), 3);
  assert.equal(await page.locator('.eduplan button[data-edu-route="propr"]').count(), 3);
  assert.equal(await page.locator('#education-free [data-free-course]').count(), 4);
  assert.match(await page.locator('#education-propr-rules').innerText(), /10K.*25K.*50K/s);
  assert.equal(await page.locator('#education-propr-rules a').getAttribute('href'), 'https://app.propr.xyz/r/TRADERAHMET');
  assert.equal(await page.locator('.eduplan button[data-edu-route="breakout100k"]').count(), 1);
  await page.locator('.eduplans-partnership').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('#eduplans-root img')].every(img => img.complete && img.naturalWidth > 0));
  await page.evaluate(() => setLang('en'));
  await page.waitForFunction(() => document.querySelector('#tab-eduplans span').textContent === 'Education');
  assert.match(await paid.innerText(), /TRC20/);
  assert.match(await breakout.innerText(), /first signup/);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, adminOnlyNavigation: true, roleSwitching: true,
    educationTermsVisible: true, pricesPreserved: true, bilingual: true, widths: [390, 768, 1024, 1440] }));
} finally { await browser.close(); }
