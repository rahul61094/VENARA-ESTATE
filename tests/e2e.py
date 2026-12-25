"""End-to-end checks against the local server (scripts/local-server.mjs).

Run:  node scripts/local-server.mjs 4321 &  python3 tests/e2e.py
Writes screenshots to tests/screenshots/ and prints a PASS/FAIL summary.
"""
import json, os, re, sys, glob, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:4321')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'tests', 'screenshots')
os.makedirs(SHOTS, exist_ok=True)

pages = sorted({'/' + os.path.relpath(f, os.path.join(ROOT, 'dist')).replace('index.html', '')
                for f in glob.glob(os.path.join(ROOT, 'dist', '**', 'index.html'), recursive=True)})
pages = [p for p in pages if not p.startswith('/admin/')]

VIEWPORTS = {
    'phone-small': (320, 640), 'phone': (390, 844), 'tablet-portrait': (768, 1024),
    'tablet-landscape': (1024, 768), 'laptop': (1440, 900), 'desktop-fhd': (1920, 1080), 'tv-4k': (3840, 2160),
}
results = []
def check(name, ok, detail=''):
    results.append((name, ok, detail))
    print(('PASS ' if ok else 'FAIL ') + name + (f' :: {detail}' if detail else ''))

with sync_playwright() as p:
    browser = p.chromium.launch()

    # 1. Every page, every viewport: loads, no overflow, no console errors, valid JSON-LD.
    for vp_name, (w, h) in VIEWPORTS.items():
        ctx = browser.new_context(viewport={'width': w, 'height': h})
        page = ctx.new_page()
        errors = []
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'fonts.g' not in m.text and 'ERR_' not in m.text else None)
        page.on('pageerror', lambda e: errors.append(str(e)))
        overflow, bad_status, bad_ld, small_targets = [], [], [], []
        for path in pages:
            r = page.goto(BASE + path, wait_until='load')
            if not r or r.status != 200:
                bad_status.append(f'{path}:{r.status if r else "none"}')
                continue
            ov = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
            if ov > 1:
                culprit = page.evaluate("""() => { const w = innerWidth; const els = [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > w + 1 && getComputedStyle(e).position !== 'fixed'); return els.slice(0,3).map(e => e.tagName + '.' + (e.className && e.className.baseVal === undefined ? e.className : '')).join(', '); }""")
                overflow.append(f'{path} (+{ov}px: {culprit})')
            for raw in page.eval_on_selector_all('script[type="application/ld+json"]', 'els => els.map(e => e.textContent)'):
                try: json.loads(raw)
                except Exception: bad_ld.append(path)
            if w <= 400:
                small = page.evaluate("""() => [...document.querySelectorAll('main a, main button, main input, main select, header button, .sticky-bar a')].filter(e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && r.height < 24 && s.display !== 'inline' && !e.closest('.prose, p, li, dd, td, .crumbs, label.check, .hp, .seg'); }).length""")
                if small: small_targets.append(f'{path}:{small}')
        check(f'[{vp_name}] all {len(pages)} pages return 200', not bad_status, ', '.join(bad_status))
        check(f'[{vp_name}] no horizontal overflow', not overflow, '; '.join(overflow[:5]))
        check(f'[{vp_name}] no JavaScript errors', not errors, '; '.join(sorted(set(errors))[:5]))
        if vp_name == 'phone': check('JSON-LD parses on every page', not bad_ld, ', '.join(bad_ld))
        if w <= 400: check(f'[{vp_name}] no block-level tap targets under 24px', not small_targets, ', '.join(small_targets[:5]))
        for shot in ['/', '/properties/', '/property/mountain-breeze-villas-tungarli-lonavala/', '/locations/lonavala/', '/contact/']:
            page.goto(BASE + shot, wait_until='load')
            page.wait_for_timeout(300)
            name = (shot.strip('/').replace('/', '_') or 'home')
            page.screenshot(path=os.path.join(SHOTS, f'{vp_name}__{name}.png'), full_page=(w < 3000))
        ctx.close()

    # 2. Listing cards open the correct detail page.
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}); page = ctx.new_page()
    page.goto(BASE + '/properties/')
    hrefs = page.eval_on_selector_all('[data-results] > li a[href^="/property/"]', 'els => els.map(e => e.getAttribute("href"))')
    ok = True
    for href in hrefs:
        r = page.goto(BASE + href)
        ref_on_page = page.locator('.prop__chips .chip', has_text='Ref.').first.inner_text() if r.status == 200 else ''
        if r.status != 200 or not ref_on_page: ok = False
    check(f'every listing card opens its detail page ({len(hrefs)} cards)', ok and len(hrefs) > 0)
    page.goto(BASE + '/properties/')
    page.locator('[data-results] > li:not([hidden]) .pcard__title a').first.click()
    page.wait_for_load_state()
    check('clicking a card navigates to /property/...', '/property/' in page.url, page.url)

    # 3. Filters, sort, URL state and empty state.
    page.goto(BASE + '/properties/')
    total_buy = page.locator('[data-results] > li:not([hidden])').count()
    page.select_option('#f-location', 'lonavala'); page.wait_for_timeout(100)
    n_lon = page.locator('[data-results] > li:not([hidden])').count()
    check('location filter narrows results (Lonavala = 2)', n_lon == 2, f'{n_lon} of {total_buy}')
    check('filter state is written to the URL', 'location=lonavala' in page.url, page.url)
    page.goto(BASE + '/properties/?location=lonavala&type=plot')
    check('shared URL restores filters; impossible combination shows empty state',
          page.locator('[data-empty]').is_visible() and page.locator('[data-results] > li:not([hidden])').count() == 0)
    page.click('[data-clear-empty]'); page.wait_for_timeout(100)
    check('clear filters restores all sale listings', page.locator('[data-results] > li:not([hidden])').count() == total_buy)
    page.check('input[name="tx"][value="rent"]', force=True); page.wait_for_timeout(100)
    rent_titles = page.locator('[data-results] > li:not([hidden]) .pcard__title').all_inner_texts()
    check('buy/rent filter shows only rentals', len(rent_titles) >= 1 and all('rent' in t.lower() for t in rent_titles), str(rent_titles))
    page.goto(BASE + '/properties/?sort=price-asc')
    prices = page.evaluate("""() => { const d = JSON.parse(document.getElementById('search-data').textContent); const order = [...document.querySelectorAll('[data-results] > li:not([hidden])')].map(li => li.dataset.slug); return order.map(s => d.find(r => r.slug === s).price).filter(p => p != null); }""")
    check('sort by price ascending orders correctly', prices == sorted(prices), str(prices))
    page.goto(BASE + '/properties/?type=apartment,penthouse')
    types = page.evaluate("""() => { const d = JSON.parse(document.getElementById('search-data').textContent); return [...document.querySelectorAll('[data-results] > li:not([hidden])')].map(li => d.find(r => r.slug === li.dataset.slug).type); }""")
    check('homepage type links (comma list) filter correctly', all(t in ('apartment', 'penthouse') for t in types) and len(types) > 0, str(types))
    page.click('[data-view="list"]')
    check('grid/list toggle switches layout', page.get_attribute('[data-results]', 'data-view') == 'list' and 'view=list' in page.url)
    ctx.close()

    # 4. Forms: validation errors, then a real submission end to end.
    lead_dir = os.path.join(ROOT, '.local-leads')
    import shutil; shutil.rmtree(lead_dir, ignore_errors=True); os.makedirs(lead_dir, exist_ok=True)
    before = len([f for f in os.listdir(lead_dir) if f.startswith('lead')]) if os.path.isdir(lead_dir) else 0
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}); page = ctx.new_page()
    page.goto(BASE + '/property/mountain-breeze-villas-tungarli-lonavala/')
    form = page.locator('form[data-form-type="property"]')
    form.locator('button[type=submit]').click()
    check('empty submit shows field errors and does not send', form.locator('[aria-invalid="true"]').count() >= 3 and form.locator('.enquiry__status').inner_text() == '')
    page.wait_for_timeout(2600)
    form.locator('input[name=name]').fill('Test Buyer (automated QA)')
    form.locator('input[name=phone]').fill('98200 12345')
    form.locator('select[name=budget]').select_option(index=3)
    form.locator('select[name=timeline]').select_option(index=1)
    form.locator('input[name=consent]').check()
    form.locator('button[type=submit]').click()
    page.wait_for_selector('.enquiry__status.is-ok, .enquiry__status.is-error', timeout=8000)
    status = form.locator('.enquiry__status').inner_text()
    check('valid property enquiry shows success message with reference', 'received' in status and 'Reference L' in status, status[:120])
    after_files = sorted(f for f in os.listdir(lead_dir) if f.startswith('lead'))
    saved = json.load(open(os.path.join(lead_dir, after_files[-1]))) if after_files else {}
    check('lead stored server-side with property reference and source page', len(after_files) == before + 1 and saved.get('propertyRef') == 'VE-LON-002' and saved.get('sourcePage', '').startswith('/property/'), json.dumps({k: saved.get(k) for k in ['id', 'propertyRef', 'sourcePage', 'phoneNormalised', 'consentVersion']}))
    dl = page.evaluate('window.dataLayer.filter(e => e.event).map(e => e.event)')
    check('generate_lead and property_enquiry events pushed to dataLayer', 'generate_lead' in dl and 'property_enquiry' in dl, str(dl))

    # Owner listing journey with UTM attribution.
    page.goto(BASE + '/list-your-property/?utm_source=instagram&utm_medium=social&utm_campaign=owners_oct')
    f2 = page.locator('form[data-form-type="owner"]')
    page.wait_for_timeout(2600)
    f2.locator('input[name=name]').fill('Owner QA')
    f2.locator('input[name=phone]').fill('9820012345')
    f2.locator('input[name=email]').fill('owner.qa@example.com')
    f2.locator('select[name=role]').select_option('Owner')
    f2.locator('select[name=propertyType]').select_option(index=3)
    f2.locator('input[name=propertyLocation]').fill('Tungarli, Lonavala')
    f2.locator('input[name=consent]').check()
    f2.locator('button[type=submit]').click()
    page.wait_for_selector('.enquiry__status.is-ok, .enquiry__status.is-error', timeout=8000)
    files = sorted(f for f in os.listdir(lead_dir) if f.startswith('lead'))
    owner = json.load(open(os.path.join(lead_dir, files[-1])))
    check('owner listing submission stored with UTM attribution', owner.get('formType') == 'owner' and owner.get('attribution', {}).get('utm_campaign') == 'owners_oct', json.dumps(owner.get('attribution')))

    # Bot behaviour: honeypot filled -> fake success, nothing stored.
    page.goto(BASE + '/contact/')
    f3 = page.locator('form[data-form-type="contact"]')
    page.wait_for_timeout(2600)
    page.evaluate("document.querySelector('form[data-form-type=contact] input[name=website]').value = 'http://spam.example'")
    f3.locator('input[name=name]').fill('Bot'); f3.locator('input[name=phone]').fill('9820012345'); f3.locator('input[name=email]').fill('bot@example.com')
    f3.locator('select[name=topic]').select_option(index=1); f3.locator('input[name=consent]').check()
    n_before = len([f for f in os.listdir(lead_dir) if f.startswith('lead')])
    f3.locator('button[type=submit]').click(); page.wait_for_timeout(1200)
    n_after = len([f for f in os.listdir(lead_dir) if f.startswith('lead')])
    check('honeypot submission is discarded silently', n_after == n_before)

    # Server-side validation rejects tampered input even without the browser checks.
    r = page.request.post(BASE + '/api/enquiry', data=json.dumps({'formType': 'contact', 'name': 'X', 'phone': '1', 'consent': '', 'startedAt': str(int(time.time()*1000) - 10000)}), headers={'Content-Type': 'application/json'})
    check('server rejects invalid submissions with 422 and field errors', r.status == 422 and 'fields' in r.json(), str(r.status))

    # 5. Mobile menu and sticky bar.
    page.goto(BASE + '/')
    page.click('.menu-toggle')
    page.wait_for_timeout(350)
    check('mobile menu opens and exposes navigation', page.locator('#primary-menu').is_visible() and page.get_attribute('.menu-toggle', 'aria-expanded') == 'true')
    page.keyboard.press('Escape')
    check('Escape closes the mobile menu', page.get_attribute('.menu-toggle', 'aria-expanded') == 'false')
    tel = page.get_attribute('.sticky-bar a[href^="tel:"]', 'href')
    wa = page.get_attribute('.sticky-bar a[href^="https://wa.me/"]', 'href')
    check('sticky bar call and WhatsApp use the verified number', tel == 'tel:+919820345994' and wa.startswith('https://wa.me/919820345994'), f'{tel} {wa[:40]}')
    all_tel = set()
    for path in pages:
        page.goto(BASE + path)
        all_tel |= set(page.eval_on_selector_all('a[href^="tel:"]', 'els => els.map(e => e.getAttribute("href"))'))
    check('no placeholder phone numbers anywhere (only +919820345994)', all_tel == {'tel:+919820345994'}, str(all_tel))
    r404 = page.goto(BASE + '/no-such-page/')
    check('unknown URLs return a real 404 page', r404.status == 404 and 'could not be found' in page.content())
    ctx.close()
    browser.close()

failed = [r for r in results if not r[1]]
print(f'\n{len(results) - len(failed)} passed, {len(failed)} failed')
sys.exit(1 if failed else 0)
