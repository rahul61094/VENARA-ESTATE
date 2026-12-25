// Site-wide browser behaviour: consent, Google Tag Manager, click tracking,
// first-touch campaign attribution. Kept dependency-free and small.

declare global {
  interface Window { dataLayer: Record<string, unknown>[]; __VE_GTM__?: string; }
}

const CONSENT_KEY = 've_consent_v1';
const ATTR_KEY = 've_attribution_v1';

function safeGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSet(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage blocked */ }
}

export function track(event: string, params: Record<string, unknown> = {}) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, ...params });
}

function loadGtm(id: string) {
  if (!id || document.getElementById('gtm-script')) return;
  window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const s = document.createElement('script');
  s.id = 'gtm-script';
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}

function initConsent() {
  const id = window.__VE_GTM__ || '';
  const banner = document.querySelector<HTMLElement>('.consent');
  const choice = safeGet(CONSENT_KEY);
  if (!id) return;
  if (choice === 'granted') loadGtm(id);
  if (!choice && banner) banner.hidden = false;
  banner?.querySelectorAll<HTMLButtonElement>('[data-consent]').forEach((b) =>
    b.addEventListener('click', () => {
      const value = b.dataset.consent === 'granted' ? 'granted' : 'denied';
      safeSet(CONSENT_KEY, value);
      banner.hidden = true;
      if (value === 'granted') loadGtm(id);
    }),
  );
  document.querySelectorAll('[data-consent-open]').forEach((el) =>
    el.addEventListener('click', () => { if (banner) banner.hidden = false; }),
  );
}

function initAttribution() {
  const params = new URLSearchParams(location.search);
  const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'];
  const found: Record<string, string> = {};
  keys.forEach((k) => { const v = params.get(k); if (v) found[k] = v.slice(0, 200); });
  const existing = safeGet(ATTR_KEY);
  // First touch wins for 30 days; a new campaign click replaces it.
  if (Object.keys(found).length || !existing) {
    safeSet(ATTR_KEY, JSON.stringify({
      ...found,
      landing_page: location.pathname,
      referrer: document.referrer ? new URL(document.referrer).hostname : '',
      ts: Date.now(),
    }));
  }
}

export function getAttribution(): Record<string, string> {
  try {
    const raw = safeGet(ATTR_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    if (Date.now() - (data.ts || 0) > 30 * 864e5) return {};
    delete data.ts;
    return data;
  } catch { return {}; }
}

function initClickTracking() {
  document.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-track]');
    if (!el) return;
    track(el.dataset.track!, {
      click_location: el.dataset.trackLocation || '',
      property_ref: el.dataset.propertyRef || document.body.dataset.propertyRef || '',
      page_path: location.pathname,
    });
  });
}

function initEnquireLinks() {
  document.querySelectorAll<HTMLAnchorElement>('[data-enquire-link]').forEach((a) => {
    if (!document.getElementById('enquire')) a.href = '/advisory-consultation/';
  });
}

export function initSite() {
  initAttribution();
  initConsent();
  initClickTracking();
  initEnquireLinks();
}
