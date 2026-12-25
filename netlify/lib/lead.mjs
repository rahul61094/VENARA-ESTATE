// Pure lead-handling logic, separated from Netlify so it can be unit tested.
import { createHash, randomBytes } from 'node:crypto';

export const CONSENT_VERSION = '2026-10-26';
export const MAX_BODY_BYTES = 12_000;
export const RATE_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 };
export const MIN_FILL_MS = 2500; // humans take longer than this to fill a form

const FORM_TYPES = ['property', 'advisory', 'owner', 'developer', 'contact'];

const FIELD_LIMITS = {
  name: 80, countryCode: 8, phone: 20, email: 120, budget: 40, timeline: 40,
  interest: 80, purpose: 20, locations: 160, role: 40, propertyType: 40,
  propertyLocation: 160, propertySize: 80, expectedPrice: 60, transaction: 40,
  company: 120, project: 160, stage: 40, reraNumber: 40, inventory: 80,
  topic: 60, message: 2000, propertyRef: 20, propertyTitle: 160, sourcePage: 200,
  preferWhatsapp: 3, consent: 3,
};

const REQUIRED = {
  property: ['name', 'phone', 'budget', 'timeline'],
  advisory: ['name', 'phone', 'budget', 'timeline', 'interest'],
  owner: ['name', 'phone', 'email', 'role', 'propertyType', 'propertyLocation'],
  developer: ['name', 'phone', 'email', 'company', 'project', 'stage'],
  contact: ['name', 'phone', 'email', 'topic'],
};

const clean = (v) =>
  String(v ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim();

/**
 * Validate and normalise a submission.
 * Returns { ok: true, lead } or { ok: false, status, error, fields? , spam? }.
 */
export function validateSubmission(input, now = Date.now()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, status: 400, error: 'Invalid request body.' };
  }
  // Honeypot: bots fill every field. Pretend success, store nothing.
  if (clean(input.website)) return { ok: false, spam: true, status: 200, error: 'spam:honeypot' };

  const started = Number(input.startedAt);
  if (!Number.isFinite(started) || now - started < MIN_FILL_MS) {
    return { ok: false, spam: true, status: 200, error: 'spam:too-fast' };
  }

  const formType = clean(input.formType);
  if (!FORM_TYPES.includes(formType)) return { ok: false, status: 400, error: 'Unknown form type.' };

  const lead = {};
  const fields = {};
  for (const [key, max] of Object.entries(FIELD_LIMITS)) {
    const v = clean(input[key]);
    if (v.length > max) fields[key] = 'This entry is too long.';
    if (v) lead[key] = v.slice(0, max);
  }

  for (const key of REQUIRED[formType]) {
    if (!lead[key]) fields[key] = 'Please complete this field.';
  }
  if (lead.name && lead.name.length < 2) fields.name = 'Enter your full name.';

  let digits = (lead.phone || '').replace(/\D/g, '');
  if (lead.countryCode === '+91') digits = digits.replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
  if (lead.phone && (digits.length < 6 || digits.length > 15)) fields.phone = 'Enter a valid mobile number.';
  if (lead.countryCode === '+91' && digits && !/^[6-9]\d{9}$/.test(digits)) {
    fields.phone = 'Enter a valid 10-digit Indian mobile number.';
  }
  if (lead.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lead.email)) fields.email = 'Enter a valid email address.';
  if (lead.consent !== 'yes') fields.consent = 'Consent is required to respond to your enquiry.';
  if (lead.propertyRef && !/^VE-[A-Z]{3}-\d{3}$/.test(lead.propertyRef)) fields.propertyRef = 'Invalid property reference.';
  if (lead.sourcePage && !lead.sourcePage.startsWith('/')) delete lead.sourcePage;

  // Link-stuffed messages are almost always spam.
  const links = (lead.message || '').match(/https?:\/\//gi) || [];
  if (links.length > 2) return { ok: false, spam: true, status: 200, error: 'spam:links' };

  if (Object.keys(fields).length) return { ok: false, status: 422, error: 'Validation failed.', fields };

  let attribution = {};
  try {
    const raw = typeof input.attribution === 'string' ? JSON.parse(input.attribution || '{}') : input.attribution || {};
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'landing_page', 'referrer']) {
      if (raw[k]) attribution[k] = clean(raw[k]).slice(0, 200);
    }
  } catch { attribution = {}; }

  lead.formType = formType;
  lead.phoneNormalised = `${lead.countryCode && lead.countryCode !== 'other' ? lead.countryCode : ''}${digits}`;
  lead.attribution = attribution;
  lead.consentVersion = CONSENT_VERSION;
  return { ok: true, lead };
}

export function newLeadId(now = new Date()) {
  const d = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `L${d}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export function hashIp(ip, salt) {
  return createHash('sha256').update(`${salt || 'venara'}:${ip || 'unknown'}`).digest('hex').slice(0, 24);
}

/**
 * Fixed-window rate limit backed by any store with get/setJSON.
 * Returns true when the request is allowed.
 */
export async function checkRateLimit(store, key, now = Date.now(), limit = RATE_LIMIT) {
  const window = Math.floor(now / limit.windowMs);
  const k = `rl/${key}/${window}`;
  const current = (await store.get(k, { type: 'json' })) || { n: 0 };
  if (current.n >= limit.max) return false;
  await store.setJSON(k, { n: current.n + 1 });
  return true;
}

export function leadSummary(lead) {
  const lines = [
    `Form: ${lead.formType}`,
    `Name: ${lead.name}`,
    `Phone: ${lead.phoneNormalised}${lead.preferWhatsapp === 'yes' ? ' (prefers WhatsApp)' : ''}`,
    lead.email && `Email: ${lead.email}`,
    lead.propertyRef && `Property: ${lead.propertyTitle || ''} (${lead.propertyRef})`,
    lead.budget && `Budget: ${lead.budget}`,
    lead.timeline && `Timeline: ${lead.timeline}`,
    lead.interest && `Looking for: ${lead.interest}`,
    lead.purpose && `Purpose: ${lead.purpose}`,
    lead.locations && `Locations: ${lead.locations}`,
    lead.role && `Role: ${lead.role}`,
    lead.propertyType && `Property type: ${lead.propertyType}`,
    lead.propertyLocation && `Property location: ${lead.propertyLocation}`,
    lead.propertySize && `Size: ${lead.propertySize}`,
    lead.expectedPrice && `Expected price: ${lead.expectedPrice}`,
    lead.transaction && `Wants to: ${lead.transaction}`,
    lead.company && `Company: ${lead.company}`,
    lead.project && `Project: ${lead.project}`,
    lead.stage && `Stage: ${lead.stage}`,
    lead.reraNumber && `RERA no.: ${lead.reraNumber}`,
    lead.inventory && `Inventory: ${lead.inventory}`,
    lead.topic && `Topic: ${lead.topic}`,
    lead.message && `Message: ${lead.message}`,
    `Source page: ${lead.sourcePage || ''}`,
    Object.keys(lead.attribution || {}).length && `Attribution: ${JSON.stringify(lead.attribution)}`,
  ];
  return lines.filter(Boolean).join('\n');
}

export const CSV_COLUMNS = [
  'id', 'receivedAt', 'formType', 'name', 'phoneNormalised', 'email', 'propertyRef', 'propertyTitle',
  'budget', 'timeline', 'interest', 'purpose', 'locations', 'role', 'propertyType', 'propertyLocation',
  'propertySize', 'expectedPrice', 'transaction', 'company', 'project', 'stage', 'reraNumber', 'inventory',
  'topic', 'message', 'preferWhatsapp', 'sourcePage', 'utm_source', 'utm_medium', 'utm_campaign', 'gclid', 'fbclid',
];

export function toCsv(leads) {
  const esc = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // prevent spreadsheet formula injection
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = leads.map((l) => CSV_COLUMNS.map((c) => esc(l[c] ?? l.attribution?.[c] ?? '')).join(','));
  return [CSV_COLUMNS.join(','), ...rows].join('\n');
}
