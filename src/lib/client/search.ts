// Client-side property search for /properties/.
// The full list is rendered in HTML (crawlable, works without JavaScript);
// this script filters, sorts and paginates it, and keeps state in the URL so
// every filtered view can be shared.

type Rec = {
  slug: string; title: string; status: string; transaction: string; type: string; categories: string[];
  location: string; micromarket: string; price: number | null; bedrooms: number | null;
  area: number | null; plotArea: number | null; construction: string; possession: string | null;
  amenities: string[]; listed: number;
};

const PAGE_SIZE = 12;
const LIST_KEYS = ['type', 'status', 'am'];

export function initPropertySearch() {
  const dataEl = document.getElementById('search-data');
  const form = document.querySelector<HTMLFormElement>('[data-filters]');
  const list = document.querySelector<HTMLUListElement>('[data-results]');
  if (!dataEl || !form || !list) return;

  const records: Rec[] = JSON.parse(dataEl.textContent || '[]');
  const items = new Map<string, HTMLLIElement>();
  list.querySelectorAll<HTMLLIElement>(':scope > li[data-slug]').forEach((li) => items.set(li.dataset.slug!, li));

  const sortEl = document.querySelector<HTMLSelectElement>('[data-sort]')!;
  const countLabel = document.querySelector('[data-count-label]')!;
  const countInline = document.querySelector('[data-count-inline]');
  const activeCount = document.querySelector('[data-active-count]');
  const empty = document.querySelector<HTMLElement>('[data-empty]')!;
  const more = document.querySelector<HTMLButtonElement>('[data-more]')!;
  const panel = document.getElementById('filters')!;
  const openBtn = document.querySelector<HTMLButtonElement>('.filter-open');
  const microSel = form.querySelector<HTMLSelectElement>('[name="micro"]');
  let shown = PAGE_SIZE;
  let category = '';

  // ---- URL <-> form ----
  function readUrl() {
    const p = new URLSearchParams(location.search);
    form.reset();
    const tx = p.get('tx');
    form.querySelectorAll<HTMLInputElement>('[name="tx"]').forEach((r) => (r.checked = r.value === (tx ?? 'buy')));
    for (const [k, v] of p.entries()) {
      if (LIST_KEYS.includes(k)) {
        const vals = v.split(',');
        form.querySelectorAll<HTMLInputElement>(`[name="${k}"]`).forEach((c) => (c.checked = vals.includes(c.value)));
      } else if (k === 'offer') {
        const c = form.querySelector<HTMLInputElement>('[name="offer"]'); if (c) c.checked = v === 'hide';
      } else if (k !== 'tx') {
        const el = form.querySelector<HTMLSelectElement>(`select[name="${k}"]`);
        if (el && [...el.options].some((o) => o.value === v)) el.value = v;
      }
    }
    category = p.get('category') || '';
    sortEl.value = p.get('sort') || 'newest';
    setView(p.get('view') === 'list' ? 'list' : 'grid', false);
    shown = Math.max(PAGE_SIZE, (Number(p.get('page')) || 1) * PAGE_SIZE);
  }

  function state() {
    const fd = new FormData(form);
    const s: Record<string, string> = {};
    for (const k of ['location', 'micro', 'min', 'max', 'bhk', 'area', 'by']) {
      const v = String(fd.get(k) || ''); if (v) s[k] = v;
    }
    for (const k of LIST_KEYS) {
      const vals = fd.getAll(k).map(String); if (vals.length) s[k] = vals.join(',');
    }
    const tx = String(fd.get('tx') ?? 'buy');
    if (tx !== 'buy') s.tx = tx;
    if (fd.get('offer')) s.offer = 'hide';
    if (category) s.category = category;
    if (sortEl.value !== 'newest') s.sort = sortEl.value;
    return s;
  }

  function writeUrl(s: Record<string, string>) {
    const p = new URLSearchParams(s);
    if (list!.dataset.view === 'list') p.set('view', 'list');
    if (shown > PAGE_SIZE) p.set('page', String(Math.ceil(shown / PAGE_SIZE)));
    const qs = p.toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  }

  // ---- filtering ----
  function matches(r: Rec, s: Record<string, string>) {
    const tx = s.tx ?? 'buy';
    if (tx && r.transaction !== tx) return false;
    if (s.location && r.location !== s.location) return false;
    if (s.micro && r.micromarket !== s.micro) return false;
    if (s.type && !s.type.split(',').includes(r.type)) return false;
    if (category && !r.categories.includes(category)) return false;
    if (r.transaction === 'buy' && r.price != null) {
      if (s.min && r.price < Number(s.min)) return false;
      if (s.max && r.price > Number(s.max)) return false;
    }
    if (s.bhk && (r.bedrooms ?? 0) < Number(s.bhk)) return false;
    if (s.area) {
      const a = (r.type === 'plot' || r.type === 'land') ? r.plotArea : r.area;
      if ((a ?? 0) < Number(s.area)) return false;
    }
    if (s.status && !s.status.split(',').includes(r.construction)) return false;
    if (s.by) {
      if (r.construction !== 'ready' && (!r.possession || r.possession.slice(0, 4) > s.by)) return false;
    }
    if (s.am && !s.am.split(',').every((a) => r.amenities.includes(a))) return false;
    if (s.offer === 'hide' && r.status === 'under-offer') return false;
    return true;
  }

  function sorted(rs: Rec[]) {
    const v = sortEl.value;
    const price = (r: Rec) => r.price ?? (v === 'price-asc' ? Infinity : -Infinity);
    return [...rs].sort((a, b) => {
      if (v === 'price-asc') return price(a) - price(b);
      if (v === 'price-desc') return price(b) - price(a);
      if (v === 'area-desc') return ((b.area ?? b.plotArea ?? 0) - (a.area ?? a.plotArea ?? 0));
      return b.listed - a.listed;
    });
  }

  function syncMicroOptions() {
    if (!microSel) return;
    const loc = (form.querySelector<HTMLSelectElement>('[name="location"]')!).value;
    [...microSel.options].forEach((o) => { if (o.value) o.hidden = !!loc && o.dataset.loc !== loc; });
    if (microSel.selectedOptions[0]?.hidden) microSel.value = '';
  }

  function render(updateUrl = true) {
    syncMicroOptions();
    const s = state();
    const hits = sorted(records.filter((r) => matches(r, s)));
    items.forEach((li) => (li.hidden = true));
    hits.forEach((r, i) => {
      const li = items.get(r.slug);
      if (!li) return;
      li.hidden = i >= shown;
      list!.appendChild(li); // re-order
    });
    const n = hits.length;
    countLabel.textContent = `${n} ${n === 1 ? 'property' : 'properties'}${n > shown ? `, showing ${shown}` : ''}`;
    if (countInline) countInline.textContent = String(n);
    empty.hidden = n > 0;
    more.hidden = n <= shown;
    const active = Object.keys(s).filter((k) => k !== 'sort').length;
    if (activeCount) activeCount.textContent = active ? String(active) : '';
    if (updateUrl) writeUrl(s);
  }

  // ---- layout ----
  function setView(v: 'grid' | 'list', update = true) {
    list!.dataset.view = v;
    document.querySelectorAll<HTMLButtonElement>('.view-toggle [data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    if (update) writeUrl(state());
  }
  document.querySelectorAll<HTMLButtonElement>('.view-toggle [data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view as 'grid' | 'list')));

  // ---- mobile drawer ----
  const setPanel = (open: boolean) => {
    panel.classList.toggle('is-open', open);
    openBtn?.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('menu-open', open);
    if (open) (panel.querySelector('select, input') as HTMLElement | null)?.focus();
    else openBtn?.focus();
  };
  openBtn?.addEventListener('click', () => setPanel(true));
  panel.querySelector('.filters__close')?.addEventListener('click', () => setPanel(false));
  panel.querySelector('[data-done]')?.addEventListener('click', () => setPanel(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('is-open')) setPanel(false); });

  // ---- events ----
  form.addEventListener('change', () => { shown = PAGE_SIZE; render(); });
  form.addEventListener('submit', (e) => e.preventDefault());
  sortEl.addEventListener('change', () => render());
  const clearAll = () => {
    form.reset();
    category = '';
    form.querySelectorAll<HTMLInputElement>('[name="tx"]').forEach((r) => (r.checked = r.value === 'buy'));
    shown = PAGE_SIZE;
    render();
  };
  form.querySelector('[data-clear]')?.addEventListener('click', (e) => { e.preventDefault(); clearAll(); });
  document.querySelector('[data-clear-empty]')?.addEventListener('click', clearAll);
  more.addEventListener('click', () => {
    const firstNew = shown;
    shown += PAGE_SIZE;
    render();
    const visible = [...list!.querySelectorAll<HTMLLIElement>(':scope > li:not([hidden])')];
    visible[firstNew]?.querySelector('a')?.focus();
  });

  readUrl();
  render(false);
}
