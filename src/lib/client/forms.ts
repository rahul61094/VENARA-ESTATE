import { getAttribution, track } from './site';

const MESSAGES: Record<string, string> = {
  name: 'Enter your full name.',
  phone: 'Enter a valid mobile number, digits only.',
  email: 'Enter a valid email address.',
  consent: 'Please agree so we can respond to your enquiry.',
};

function errorEl(input: HTMLElement): HTMLElement | null {
  const field = input.closest('.field');
  return field?.querySelector('.field-error') ?? null;
}

function validateField(input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): boolean {
  const err = errorEl(input);
  let ok = input.checkValidity();
  if (ok && input.name === 'phone') {
    const digits = input.value.replace(/\D/g, '');
    ok = digits.length >= 6 && digits.length <= 15;
  }
  input.setAttribute('aria-invalid', ok ? 'false' : 'true');
  if (err) {
    if (!err.id) err.id = `${input.id || input.name}-error`;
    input.setAttribute('aria-describedby', err.id);
    err.textContent = ok ? '' : MESSAGES[input.name] || (input.tagName === 'SELECT' ? 'Please choose an option.' : 'Please complete this field.');
  }
  return ok;
}

function setStatus(form: HTMLFormElement, kind: 'ok' | 'error', html: string) {
  const status = form.querySelector<HTMLElement>('.enquiry__status');
  if (!status) return;
  status.className = `enquiry__status is-${kind}`;
  status.innerHTML = html;
  status.focus();
}

export function initEnquiryForms() {
  document.querySelectorAll<HTMLFormElement>('form[data-enquiry-form]').forEach((form) => {
    if (form.dataset.ready) return;
    form.dataset.ready = '1';
    const started = form.querySelector<HTMLInputElement>('input[name="startedAt"]');
    if (started) started.value = String(Date.now());

    const fields = Array.from(form.querySelectorAll<HTMLInputElement>('input:not([type=hidden]):not([name=website]), select, textarea'));
    fields.forEach((f) => f.addEventListener('blur', () => { if (f.value || f.type === 'checkbox') validateField(f); }));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const invalid = fields.filter((f) => !validateField(f));
      if (invalid.length) { invalid[0].focus(); return; }

      const attr = form.querySelector<HTMLInputElement>('input[name="attribution"]');
      if (attr) attr.value = JSON.stringify(getAttribution());

      const data = Object.fromEntries(new FormData(form).entries());
      if (import.meta.env.PUBLIC_SHOW_DEMO === 'true' && !import.meta.env.PUBLIC_FORM_ENDPOINT) {
        setStatus(form, 'error', '<p><strong>Preview only: this enquiry was not sent.</strong></p><p>Your entries passed validation. Forms send and store enquiries once the site is deployed with its backend.</p>');
        return;
      }
      form.setAttribute('data-busy', '');
      try {
        const res = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.ok) throw Object.assign(new Error(body.error || `HTTP ${res.status}`), { fieldErrors: body.fields });

        const type = form.dataset.formType || 'contact';
        track('generate_lead', { form_type: type, property_ref: data.propertyRef || '', lead_id: body.id || '' });
        if (type === 'owner' || type === 'developer') track('listing_submission', { form_type: type });
        if (type === 'property') track('property_enquiry', { property_ref: data.propertyRef || '' });

        form.querySelectorAll('.enquiry__grid, .enquiry__actions').forEach((el) => ((el as HTMLElement).hidden = true));
        setStatus(form, 'ok', `<p><strong>Thank you. Your enquiry has been received.</strong></p><p>Reference ${body.id ?? ''}. An advisor will contact you within one working day, usually much sooner during office hours.</p>`);
      } catch (err) {
        const fe = (err as { fieldErrors?: Record<string, string> }).fieldErrors;
        if (fe) {
          Object.entries(fe).forEach(([name, msg]) => {
            const input = form.querySelector<HTMLInputElement>(`[name="${name}"]`);
            const el = input && errorEl(input);
            if (input && el) { input.setAttribute('aria-invalid', 'true'); el.textContent = msg; }
          });
        }
        const wa = form.querySelector<HTMLAnchorElement>('a[data-track="whatsapp_click"]')?.href || '#';
        setStatus(form, 'error', `<p><strong>Your enquiry could not be sent.</strong></p><p>${fe ? 'Please check the highlighted fields and try again.' : 'Please try again in a moment, or message us on <a href="' + wa + '" target="_blank" rel="noopener">WhatsApp</a>.'}</p>`);
      } finally {
        form.removeAttribute('data-busy');
      }
    });
  });
}
