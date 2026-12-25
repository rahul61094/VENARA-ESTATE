# Audit-to-implementation checklist

Source: *Venara Estate — Website Audit & Portal Transformation Blueprint* (26 Oct 2026).
Priorities: **P0** essential for a safe launch, **P1** credibility, SEO and leads, **P2** after launch.
Status: **Done** (built and verified in testing), **Owner** (needs information or access only the owner has), **Later**.

| # | Audit finding | Impact | Fix implemented | Verified by | Priority | Status |
|---|---|---|---|---|---|---|
| 1 | `tel:` links dialled placeholder +91 98765 43210; contact page displayed it | Lost calls, trust | One phone source (`src/data/site.json`); every call link generated from it | E2E test scans all pages: only `tel:+919820345994` exists | P0 | Done |
| 2 | "Test Blog Post" live on homepage and /insights | Credibility | Removed; journal launches with 3 original guides | Link checker fails the build on placeholder text | P0 | Done |
| 3 | 2 of 3 listing images were broken Google Drive links; 3rd was stock | Trust, misleading | No stock photos on listings. Missing photography shows a labelled line illustration ("Photography in preparation") | Visual review | P0 | Done (real photos: Owner) |
| 4 | Listing cards showed copied or contradictory specs | Misleading | Cards and pages built from structured fields; every area labelled carpet / built-up / usable / plot | Template review; unverified figures omitted (e.g. bathrooms) | P0 | Done |
| 5 | Mumbai "Sea-View Penthouse" was likely demo content | Fabricated inventory risk | Not migrated. Demo listings exist only in preview builds, clearly labelled and noindexed | Production build has 2 listings only | P0 | Done |
| 6 | Unsourced claims (15+ years, 500+ properties, ₹1000 Cr, 98%), developer logos, awards | Legal and trust risk | All removed. Trust built from verifiable facts and a "What we will never do" commitment | Content review | P0 | Done |
| 7 | No MahaRERA agent registration number | Compliance | Field in Site settings; shown in footer, About and disclaimer once entered. Per-listing RERA number and QR fields | Renders only when present | P0 | **Owner: supply number** |
| 8 | No property detail pages; enquiries lost property context | SEO, conversion | `/property/[slug]/` pages; enquiry and WhatsApp messages carry the reference ID; lead stores `propertyRef` and `sourcePage` | E2E: every card opens its page; lead record contains `VE-LON-002` | P0 | Done |
| 9 | One HTML shell for every URL; no robots.txt, sitemap, canonicals, schema; soft 404s | Invisible to search | Static HTML per page (Astro); unique titles/descriptions; canonical; robots.txt; XML sitemap; JSON-LD; real 404 | Link checker; Lighthouse SEO 100; E2E 404 test | P0 | Done |
| 10 | No analytics; session recorder without notice | No measurement; privacy risk | GTM loads only after consent; events `generate_lead`, `property_enquiry`, `listing_submission`, `whatsapp_click`, `call_click`; UTM/gclid/fbclid first-touch attribution saved with each lead | E2E: dataLayer events and UTM on stored lead | P0 | Done (GTM ID: Owner) |
| 11 | No privacy policy, terms, disclaimer, consent | Legal | Privacy, terms, listing disclaimer, cookie policy; consent checkbox on every form; consent version stored with lead | Pages live; server rejects missing consent | P0 | Done (**legal review: Owner**) |
| 12 | Form backend unknown | Lost leads | Serverless function: server-side validation, honeypot, timing check, link-spam filter, 5 per 10 min rate limit, hashed IPs, storage in Netlify Blobs, email (Resend) and CRM webhook, password-protected inbox and CSV export | 18 unit tests; E2E submission stored locally | P0 | Done (end-to-end on Netlify: after deploy) |
| 13 | ~17 MB homepage images | Speed | No heavy images; Netlify Image CDN resizes uploads to AVIF/WebP with `srcset`; lazy loading | Lighthouse mobile performance 99–100, LCP 1.5–1.7 s (local) | P1 | Done |
| 14 | Inconsistent email and address | Local SEO | Single source in Site settings | Content review | P1 | Done |
| 15 | Hash-anchor navigation, no About/Services pages | Structure | Full sitemap: properties, locations, services, journal, about, three journeys, contact, legal | Link checker | P1 | Done |
| 16 | Long mobile pages, no sticky enquiry | Mobile conversion | Sticky Call / WhatsApp / Enquire bar; 44 px targets; full-screen menu | E2E at 320 and 390 px | P1 | Done |
| 17 | Markets promoted with no stock (Alibaug, Dubai); Karjat, plots missing | Dead ends | Locations: South Mumbai, Western Suburbs, Lonavala, Karjat, Alibaug, each with useful content and a shortlist request when empty. Dubai removed until services are confirmed | Content review | P1 | Done |
| 18 | Weak testimonials | Trust | None shown (none verified). Add only with written consent | — | P1 | Owner |
| 19 | No content management | Maintainability | Decap CMS at `/admin/` for properties, locations, articles, services and site settings | Config mirrors schema; build fails on invalid entries | P1 | Done (connect GitHub: Owner) |
| 20 | Accessibility gaps | Usability | Labels, focus styles, skip link, reduced motion, aria states | Lighthouse accessibility 100 | P1 | Done |
| 21 | Map view, saved properties, comparison, alerts | Discovery | Not built: inventory too small to justify | — | P2 | Later |
| 22 | Developer/broker self-listing, paid placements | Revenue | Not built: per audit, validate demand first | — | P2 | Later |
