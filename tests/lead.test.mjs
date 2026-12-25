import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSubmission, checkRateLimit, toCsv, hashIp, newLeadId } from '../netlify/lib/lead.mjs';

const now = 1_800_000_000_000;
const base = {
  formType: 'property', name: 'Asha Mehta', countryCode: '+91', phone: '98200 12345',
  budget: '₹5–10 Cr', timeline: '3–6 months', consent: 'yes', startedAt: String(now - 20_000),
  propertyRef: 'VE-LON-002', propertyTitle: 'Mountain Breeze Villas', sourcePage: '/property/x/',
  attribution: JSON.stringify({ utm_source: 'google', utm_campaign: 'lonavala', evil: 'x' }),
};

test('accepts a valid property enquiry and normalises it', () => {
  const r = validateSubmission(base, now);
  assert.equal(r.ok, true);
  assert.equal(r.lead.phoneNormalised, '+919820012345');
  assert.deepEqual(r.lead.attribution, { utm_source: 'google', utm_campaign: 'lonavala' });
  assert.equal(r.lead.consentVersion, '2026-10-26');
});

test('rejects missing consent with a field error', () => {
  const r = validateSubmission({ ...base, consent: '' }, now);
  assert.equal(r.ok, false);
  assert.equal(r.status, 422);
  assert.ok(r.fields.consent);
});

test('rejects invalid Indian mobile numbers', () => {
  const r = validateSubmission({ ...base, phone: '12345' }, now);
  assert.equal(r.ok, false);
  assert.ok(r.fields.phone);
});

test('accepts an Indian number typed with +91 prefix', () => {
  const r = validateSubmission({ ...base, phone: '+91 98200 12345' }, now);
  assert.equal(r.ok, true);
  assert.equal(r.lead.phoneNormalised, '+919820012345');
});

test('accepts international numbers for NRIs', () => {
  assert.equal(validateSubmission({ ...base, countryCode: '+971', phone: '50 123 4567' }, now).ok, true);
});

test('requires form-specific fields (owner form)', () => {
  const r = validateSubmission({ ...base, formType: 'owner' }, now);
  assert.equal(r.ok, false);
  for (const f of ['email', 'role', 'propertyType', 'propertyLocation']) assert.ok(r.fields[f], f);
});

test('flags honeypot, too-fast and link spam silently', () => {
  assert.equal(validateSubmission({ ...base, website: 'http://spam' }, now).spam, true);
  assert.equal(validateSubmission({ ...base, startedAt: String(now - 500) }, now).spam, true);
  assert.equal(validateSubmission({ ...base, message: 'http://a http://b http://c' }, now).spam, true);
});

test('strips angle brackets and control characters', () => {
  const r = validateSubmission({ ...base, message: '<script>alert(1)</script>\u0000hi' }, now);
  assert.equal(r.ok, true);
  assert.ok(!/[<>\u0000]/.test(r.lead.message));
});

test('rejects unknown form types and malformed refs', () => {
  assert.equal(validateSubmission({ ...base, formType: 'admin' }, now).status, 400);
  assert.ok(validateSubmission({ ...base, propertyRef: '../../x' }, now).fields.propertyRef);
});

test('rate limit allows 5 per window then blocks', async () => {
  const mem = new Map();
  const store = { get: async (k) => mem.get(k) ?? null, setJSON: async (k, v) => { mem.set(k, v); } };
  const results = [];
  for (let i = 0; i < 7; i++) results.push(await checkRateLimit(store, 'ip1', now));
  assert.deepEqual(results, [true, true, true, true, true, false, false]);
  assert.equal(await checkRateLimit(store, 'ip1', now + 11 * 60 * 1000), true);
});

test('CSV export neutralises spreadsheet formulas and quotes commas', () => {
  const csv = toCsv([{ id: 'L1', name: '=HYPERLINK("x")', message: 'a, b' }]);
  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /"a, b"/);
});

test('ip hashes are stable and not reversible-looking', () => {
  assert.equal(hashIp('1.2.3.4', 's'), hashIp('1.2.3.4', 's'));
  assert.notEqual(hashIp('1.2.3.4', 's'), hashIp('1.2.3.5', 's'));
  assert.match(newLeadId(new Date('2026-10-26T00:00:00Z')), /^L20261026-[0-9A-F]{6}$/);
});
