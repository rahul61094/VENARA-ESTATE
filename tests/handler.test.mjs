import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../netlify/functions/enquiry.mjs';

function memStore({ failOn } = {}) {
  const m = new Map();
  return {
    m,
    get: async (k) => { if (failOn === 'get') throw new Error('boom'); return m.get(k) ?? null; },
    setJSON: async (k, v) => { if (failOn === 'set' && k.startsWith('lead/')) throw new Error('boom'); m.set(k, v); },
  };
}
const body = (over = {}) => JSON.stringify({
  formType: 'contact', name: 'Asha Mehta', countryCode: '+91', phone: '9820012345', email: 'a@example.com',
  topic: 'Buying a property', consent: 'yes', startedAt: String(Date.now() - 10_000), ...over,
});
const post = (h, b, headers = {}) => h(new Request('https://www.venaraestate.com/api/enquiry', {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: b,
}), { ip: '203.0.113.9' });

test('stores a valid lead and returns its id', async () => {
  const store = memStore();
  const r = await post(createHandler(() => store), body());
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.match(j.id, /^L\d{8}-[0-9A-F]{6}$/);
  const lead = [...store.m.entries()].find(([k]) => k.startsWith('lead/'))[1];
  assert.equal(lead.name, 'Asha Mehta');
  assert.equal(lead.ipHash.length, 24);
  assert.ok(!JSON.stringify(lead).includes('203.0.113.9'), 'raw IP must not be stored');
});

test('returns 422 with field errors for invalid input', async () => {
  const r = await post(createHandler(() => memStore()), body({ email: 'nope', consent: '' }));
  assert.equal(r.status, 422);
  const j = await r.json();
  assert.ok(j.fields.email && j.fields.consent);
});

test('rejects non-POST, oversized and malformed requests', async () => {
  const h = createHandler(() => memStore());
  assert.equal((await h(new Request('https://x/api/enquiry'), {})).status, 405);
  assert.equal((await post(h, 'x'.repeat(20_000))).status, 413);
  assert.equal((await post(h, '{bad json')).status, 400);
});

test('blocks the sixth submission from one IP within 10 minutes', async () => {
  const store = memStore();
  const h = createHandler(() => store);
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push((await post(h, body())).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
});

test('fails open if the rate-limit store errors, and reports storage failure honestly', async () => {
  assert.equal((await post(createHandler(() => memStore({ failOn: 'get' })), body())).status, 200);
  const r = await post(createHandler(() => memStore({ failOn: 'set' })), body());
  assert.equal(r.status, 500);
  assert.match((await r.json()).error, /WhatsApp or by phone/);
});

test('rejects cross-site posts when an allowed origin is configured', async () => {
  process.env.ALLOWED_ORIGINS = 'https://www.venaraestate.com';
  const h = createHandler(() => memStore());
  assert.equal((await post(h, body(), { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(h, body(), { origin: 'https://www.venaraestate.com' })).status, 200);
  delete process.env.ALLOWED_ORIGINS;
});
