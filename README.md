# Venara Estate website

Production source for **www.venaraestate.com**, rebuilt from the website audit of 26 October 2026.

- **Stack:** Astro 7 (static pages) · Decap CMS (content admin at `/admin/`) · Netlify (hosting, HTTPS, image resizing, serverless enquiry function, Netlify Blobs lead storage).
- **Pages:** home, searchable property listings, property detail pages, 5 location guides, 8 service pages, journal with 3 original guides, About, three enquiry journeys (buyers, owners, developers), contact, privacy, terms, cookies, listing disclaimer, TV presentation mode (`/presentation/`), 404.
- **Lead capture:** `/api/enquiry` with server-side validation, spam protection and rate limiting; leads stored, emailed and optionally sent to a CRM; private inbox at `/admin/leads`.

## Documentation

| Document | For |
|---|---|
| [docs/IMPLEMENTATION-CHECKLIST.md](docs/IMPLEMENTATION-CHECKLIST.md) | How each audit finding was fixed and verified (P0/P1/P2) |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | GitHub, Netlify, environment variables, CMS login, domain and DNS switch, rollback, Search Console, GTM |
| [docs/CONTENT-GUIDE.md](docs/CONTENT-GUIDE.md) | Adding and updating properties, statuses, articles, settings; reviewing enquiries |
| [docs/MAINTENANCE.md](docs/MAINTENANCE.md) | Routine tasks, backup and recovery, local development, post-launch SEO checklist |
| [.env.example](.env.example) | Every environment variable explained |

## Quick start

```bash
npm install
npm run dev          # http://localhost:4321
npm test             # 18 unit tests (lead validation and the enquiry function)
npm run build && npm run check   # production build + link and metadata checks
```

## Launch blockers (owner action required)

These cannot be completed without the owner's information or accounts. The site must not be switched to the live domain until items 1–4 are done.

1. **Hosting accounts.** Create the GitHub repository and Netlify site, set environment variables, then run the on-Netlify form test (DEPLOYMENT.md steps 1–4). End-to-end lead storage on Netlify has not been tested because no Netlify account was available.
2. **Verify the two Lonavala listings.** They are migrated from the old site's own descriptions and are marked "being re-verified". Confirm with the owner and developer: current price and availability, plot and built-up areas, bathroom counts, NA order and title (Kunenama villa), developer name, OC copy and RERA registration or exemption (Mountain Breeze Villas). Then tick "verified" in the CMS, or set them to Draft.
3. **MahaRERA agent registration number.** Enter it in Site settings. MahaRERA requires agents' advertising to carry registration details. It is not shown anywhere until supplied.
4. **Legal review** of the privacy policy, terms, listing disclaimer and cookie policy by Indian counsel (DPDP Act 2023 and Rules, RERA). Specific points: data retention period (24 months proposed), processing outside India by service providers, and wording on agent registration.
5. **DNS access** to switch www.venaraestate.com, after the above (DEPLOYMENT.md step 6). Record current DNS records first for rollback.

## Can be added after launch

- Real property photography (pages show labelled line illustrations until then; no stock photos).
- Official logo file (the header currently uses a typographic wordmark).
- Google Tag Manager ID, Search Console verification, Resend email and CRM webhook.
- Founder and advisor profiles with photos, and testimonials with written consent.
- Social profile links and the Google Business Profile URL (Site settings).
- More verified listings, and more journal articles.

## Deferred deliberately (P2)

Map view, saved properties, comparison, user accounts, alerts, developer self-listing and paid placement. Per the audit, build these once inventory and demand justify them.
