// POST /api/enquiry  — receives every website enquiry.
// Stores the lead in Netlify Blobs (store "leads"), then forwards it by email
// (Resend) and/or to a CRM webhook when those are configured.
import { getStore } from '@netlify/blobs';
import {
  validateSubmission, newLeadId, hashIp, checkRateLimit, leadSummary, MAX_BODY_BYTES,
} from '../lib/lead.mjs';

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

async function withTimeout(promise, ms = 6000) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

async function notifyEmail(lead) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.LEAD_NOTIFY_TO;
  const from = process.env.LEAD_NOTIFY_FROM;
  if (!key || !to || !from) return 'skipped';
  const subject = `New ${lead.formType} enquiry${lead.propertyRef ? ` for ${lead.propertyRef}` : ''}: ${lead.name}`;
  const res = await withTimeout(fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: to.split(',').map((s) => s.trim()), subject, text: `${leadSummary(lead)}\n\nLead ID: ${lead.id}` }),
  }));
  return res.ok ? 'sent' : `failed:${res.status}`;
}

async function notifyWebhook(lead) {
  const url = process.env.LEAD_WEBHOOK_URL;
  if (!url) return 'skipped';
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.LEAD_WEBHOOK_SECRET) headers['X-Venara-Secret'] = process.env.LEAD_WEBHOOK_SECRET;
  const { ipHash, userAgent, ...publicLead } = lead;
  const res = await withTimeout(fetch(url, { method: 'POST', headers, body: JSON.stringify(publicLead) }));
  return res.ok ? 'sent' : `failed:${res.status}`;
}

export function createHandler(getLeadStore = () => getStore({ name: 'leads', consistency: 'strong' })) {
 return async (req, context) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (req.method !== 'POST') return json(405, { ok: false, error: 'Method not allowed.' });

  // Same-origin only: reject cross-site form posts.
  const origin = req.headers.get('origin');
  const allowed = (process.env.ALLOWED_ORIGINS || process.env.URL || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (origin && allowed.length && !allowed.includes(origin) && !(process.env.DEPLOY_PRIME_URL && origin === process.env.DEPLOY_PRIME_URL)) {
    return json(403, { ok: false, error: 'Forbidden.' });
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return json(413, { ok: false, error: 'Request too large.' });

  let input;
  try {
    input = (req.headers.get('content-type') || '').includes('application/json')
      ? JSON.parse(raw)
      : Object.fromEntries(new URLSearchParams(raw));
  } catch {
    return json(400, { ok: false, error: 'Invalid request body.' });
  }

  const store = getLeadStore();
  const ipHash = hashIp(context?.ip || req.headers.get('x-nf-client-connection-ip'), process.env.IP_HASH_SALT);

  let withinLimit = true;
  try { withinLimit = await checkRateLimit(store, ipHash); }
  catch (err) { console.error('rate_limit_check_failed', err); } // fail open: never lose a genuine lead
  if (!withinLimit) {
    return json(429, { ok: false, error: 'Too many enquiries from this connection. Please try again in a few minutes or contact us on WhatsApp.' });
  }

  const result = validateSubmission(input);
  if (result.spam) return json(200, { ok: true, id: newLeadId() }); // silent discard
  if (!result.ok) return json(result.status, { ok: false, error: result.error, fields: result.fields });

  const now = new Date();
  const lead = {
    id: newLeadId(now),
    receivedAt: now.toISOString(),
    ...result.lead,
    ipHash,
    userAgent: (req.headers.get('user-agent') || '').slice(0, 160),
    status: 'new',
  };

  try {
    await store.setJSON(`lead/${lead.receivedAt}-${lead.id}`, lead);
  } catch (err) {
    console.error('lead_store_failed', lead.id, err);
    return json(500, { ok: false, error: 'Your enquiry could not be saved. Please contact us on WhatsApp or by phone.' });
  }

  const [email, webhook] = await Promise.allSettled([notifyEmail(lead), notifyWebhook(lead)]);
  console.log('lead_received', lead.id, lead.formType, {
    email: email.status === 'fulfilled' ? email.value : 'error',
    webhook: webhook.status === 'fulfilled' ? webhook.value : 'error',
  });

  return json(200, { ok: true, id: lead.id });
 };
}

export default createHandler();

export const config = { path: '/api/enquiry' };
