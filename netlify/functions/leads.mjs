// GET /admin/leads        — password-protected list of website enquiries
// GET /admin/leads?format=csv — the same as a CSV download
// Credentials come from LEADS_USERNAME and LEADS_PASSWORD environment variables.
import { getStore } from '@netlify/blobs';
import { timingSafeEqual } from 'node:crypto';
import { toCsv } from '../lib/lead.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

const baseHeaders = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY' };

export default async (req) => {
  const user = process.env.LEADS_USERNAME;
  const pass = process.env.LEADS_PASSWORD;
  if (!user || !pass || pass.length < 12) {
    return new Response('Leads inbox is not configured. Set LEADS_USERNAME and a LEADS_PASSWORD of at least 12 characters.', { status: 503, headers: baseHeaders });
  }
  const auth = req.headers.get('authorization') || '';
  const [scheme, encoded] = auth.split(' ');
  const [u, ...rest] = scheme === 'Basic' && encoded ? Buffer.from(encoded, 'base64').toString().split(':') : [];
  if (!(u && safeEqual(u, user) && safeEqual(rest.join(':'), pass))) {
    return new Response('Authentication required.', { status: 401, headers: { ...baseHeaders, 'WWW-Authenticate': 'Basic realm="Venara leads", charset="UTF-8"' } });
  }

  const store = getStore({ name: 'leads', consistency: 'strong' });
  const { blobs } = await store.list({ prefix: 'lead/' });
  const keys = blobs.map((b) => b.key).sort().reverse().slice(0, 1000);
  const leads = (await Promise.all(keys.map((k) => store.get(k, { type: 'json' })))).filter(Boolean);

  const url = new URL(req.url);
  if (url.searchParams.get('format') === 'csv') {
    return new Response(toCsv(leads), {
      headers: { ...baseHeaders, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="venara-leads-${new Date().toISOString().slice(0, 10)}.csv"` },
    });
  }

  const rows = leads.map((l) => `
    <tr>
      <td>${esc(new Date(l.receivedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }))}<br><small>${esc(l.id)}</small></td>
      <td>${esc(l.formType)}</td>
      <td><strong>${esc(l.name)}</strong><br><a href="tel:${esc(l.phoneNormalised)}">${esc(l.phoneNormalised)}</a>${l.preferWhatsapp === 'yes' ? ' <small>(WhatsApp)</small>' : ''}<br>${l.email ? `<a href="mailto:${esc(l.email)}">${esc(l.email)}</a>` : ''}</td>
      <td>${esc(l.propertyRef || '')} ${esc(l.propertyTitle || '')}<br>${esc([l.budget, l.timeline, l.interest, l.topic, l.propertyType, l.propertyLocation, l.company, l.project].filter(Boolean).join(' · '))}</td>
      <td>${esc(l.message || '')}</td>
      <td><small>${esc(l.sourcePage || '')}<br>${esc(Object.entries(l.attribution || {}).map(([k, v]) => `${k}=${v}`).join(' '))}</small></td>
    </tr>`).join('');

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Venara leads</title>
  <style>body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#262725;background:#fbf9f4}h1{font-weight:600}table{border-collapse:collapse;width:100%;background:#fff}th,td{border:1px solid #d9cfbd;padding:8px;vertical-align:top;text-align:left}th{background:#ece3d3}a{color:#1f3b2f}.top{display:flex;gap:16px;align-items:center;flex-wrap:wrap}</style></head>
  <body><div class="top"><h1>Website enquiries (${leads.length})</h1><a href="?format=csv">Download CSV</a></div>
  <p>Personal data. Do not forward or share this page. Delete exported files when no longer needed.</p>
  <div style="overflow-x:auto"><table><thead><tr><th>Received</th><th>Form</th><th>Contact</th><th>Interest</th><th>Message</th><th>Source</th></tr></thead><tbody>${rows || '<tr><td colspan="6">No enquiries yet.</td></tr>'}</tbody></table></div></body></html>`;
  return new Response(html, { headers: { ...baseHeaders, 'Content-Type': 'text/html; charset=utf-8' } });
};

export const config = { path: '/admin/leads' };
