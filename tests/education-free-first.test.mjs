import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const plans = fs.readFileSync(new URL('../assets/edu-plans.mjs', import.meta.url), 'utf8');

test('eğitim sayfası ilgi alanına göre ücretsiz video eşler', () => {
  assert.match(html, /id="edu-interest"/);
  for (const id of ['all', 'teknik', 'temel', 'psikoloji', 'onchain', 'islem']) {
    assert.match(html, new RegExp(`data-interest="${id}"`), id + ' ilgi düğmesi eksik');
  }
  assert.match(html, /let eduInterest = 'all'/);
  assert.match(html, /const EDU_INTEREST_KEY = 'alfa-edu-interest:v1'/);
  assert.match(html, /localStorage\.setItem\(EDU_INTEREST_KEY, eduInterest\)/);
  assert.match(html, /secId !== eduInterest/);
  assert.match(html, /renderEduStarter\(eduCourses\(\)\)/);
});

test('Mentorship eğitim sayfalarında ücretsiz içerikten sonra gelir', () => {
  const hero = html.slice(html.indexOf('id="edu-hero"'), html.indexOf('id="edu-start"'));
  assert.doesNotMatch(hero, /edu-hero-plans|page=eduplans/, 'Mentorship hero eylemlerinde yer almamalı');
  assert.ok(html.indexOf('id="edu-mentorship-cta"') > html.indexOf('id="edu-catalog"'), 'Mentorship bağlantısı katalogdan sonra olmalı');
  assert.ok(plans.indexOf("root.appendChild(paid)") > plans.indexOf("root.appendChild(alumni)"), 'Mentorship en altta olmalı');
  assert.ok(plans.indexOf("section('education-curriculum'") < plans.indexOf("section('education-paid'"));
  const offerTop = plans.slice(plans.indexOf("section('education-start'"), plans.indexOf("section('education-free'"));
  assert.doesNotMatch(offerTop, /Mentorship/, 'eğitim girişi ücretsiz içerikle başlamalı');
});
