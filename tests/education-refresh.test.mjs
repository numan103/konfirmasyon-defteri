import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { educationCSV } from '../assets/education-crm-model.mjs';

test('public copy advertises the single Mentorship; legacy two-month coaching stays only in checkout/CRM contracts', () => {
  const plans = fs.readFileSync('assets/edu-plans.mjs', 'utf8');
  const checkout = fs.readFileSync('assets/edu-checkout.mjs', 'utf8');
  assert.match(plans, /Haftada 1 canlı/);
  assert.match(plans, /30 video/);
  assert.doesNotMatch(plans, /haftada 2 birebir|Two private lessons weekly/);
  assert.match(checkout, /2 aylık süreç/, 'legacy coaching contracts keep their cadence text in checkout');
  assert.doesNotMatch(plans + checkout, /3 ay|three months|Three-month|3 months|3-month/);
});
test('education keeps the curriculum, explicit offers and sourced alumni excerpts', () => {
  const plans = fs.readFileSync('assets/edu-plans.mjs', 'utf8');
  for (const id of ['education-curriculum', 'education-paid', 'education-alumni']) assert.ok(plans.includes(id));
  for (const name of ['Zeq', 'Klaus', 'Mehmet Emin']) assert.ok(plans.includes(name));
  assert.match(plans, /edu-alumni-reviews-2.png/);
});
test('CSV uses each saved contract cadence, not a hardcoded new offer', () => {
  const record = { plan:'coaching', privateSchedule:{perWeek:2,months:2} };
  assert.match(educationCSV([record]), /Haftada 2 ders \/ 2 ay/);
  assert.match(educationCSV([{...record,privateSchedule:{perWeek:2,months:3}}]), /Haftada 2 ders \/ 3 ay/);
});
