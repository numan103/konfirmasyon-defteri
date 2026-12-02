import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { educationCSV } from '../assets/education-crm-model.mjs';

test('education copy and checkout consistently advertise two months', () => {
  const plans = fs.readFileSync('assets/edu-plans.mjs', 'utf8');
  const checkout = fs.readFileSync('assets/edu-checkout.mjs', 'utf8');
  assert.match(plans, /2 ay boyunca haftada 2 birebir ders/);
  assert.match(plans, /Two private lessons weekly for two months/);
  assert.match(checkout, /2 aylık süreç/);
  assert.doesNotMatch(plans + checkout, /3 ay|three months|Three-month|3 months|3-month/);
});
test('education includes programme images, explicit offers and sourced alumni excerpts', () => {
  const plans = fs.readFileSync('assets/edu-plans.mjs', 'utf8');
  for (const id of ['education-programme', 'education-opportunities', 'education-alumni']) assert.ok(plans.includes(id));
  for (const name of ['Zeq', 'Klaus', 'Mehmet Emin']) assert.ok(plans.includes(name));
  assert.match(plans, /edu-alumni-reviews-2.png/);
  assert.match(plans, /edu-technical.jpg/);
});
test('CSV uses each saved contract cadence, not a hardcoded new offer', () => {
  const record = { plan:'coaching', privateSchedule:{perWeek:2,months:2} };
  assert.match(educationCSV([record]), /Haftada 2 ders \/ 2 ay/);
  assert.match(educationCSV([{...record,privateSchedule:{perWeek:2,months:3}}]), /Haftada 2 ders \/ 3 ay/);
});
