# Maintenance, backup and monitoring

## Routine

| When | Task |
|---|---|
| Daily | Respond to enquiries (aim: within 15 minutes in office hours) |
| Weekly | Check `/admin/leads` against the CRM; confirm availability of every live listing with owners |
| Monthly | Review listings older than 30 days; check Search Console for errors; export leads CSV to secure storage and delete leads older than 24 months (privacy policy) |
| Quarterly | `npm outdated` and update dependencies on a branch; test the deploy preview before merging; update the Decap CMS version in `public/admin/index.html` deliberately |
| Yearly | Review privacy policy, terms and disclaimer with counsel; renew the domain |

## Backup and recovery

- **Code and content:** every change is a commit in GitHub, the full history. Keep a second copy with GitHub's "Download ZIP" monthly.
- **Leads:** stored in Netlify Blobs (store `leads`). Export the CSV monthly from `/admin/leads?format=csv` to encrypted storage. Leads are also emailed and/or sent to the CRM webhook if configured, giving a second copy.
- **Deploys:** Netlify keeps every deploy. Roll back with "Publish deploy" on any earlier version.
- **Lost admin access:** CMS access is GitHub repository access; manage collaborators in GitHub. Leads inbox access is the `LEADS_*` environment variables in Netlify.

## Local development

```bash
npm install
npm run dev                 # http://localhost:4321
npx decap-server            # in a second terminal, to use /admin/ locally
npm test                    # unit tests for lead handling (18 tests)
npm run build && npm run check   # build, then check links and metadata
PUBLIC_SHOW_DEMO=true PUBLIC_FORM_ENDPOINT=/api/enquiry npm run build
node scripts/local-server.mjs 4321 &  python3 tests/e2e.py   # browser tests, 46 checks
```

## Post-launch SEO and monitoring checklist

- [ ] Search Console domain property verified; sitemap submitted
- [ ] Coverage report: all key pages indexed within 2–4 weeks; no unexpected "noindex" or 404
- [ ] Google Business Profile claimed; name, address and phone match the website exactly
- [ ] PageSpeed Insights field data (once traffic exists): LCP under 2.5 s, CLS under 0.1, INP under 200 ms
- [ ] GA4: `generate_lead` arriving; monthly report of enquiries by source/medium
- [ ] Uptime monitoring on `/` and `/api/enquiry` (e.g. a free uptime monitor that alerts by email)
- [ ] Monthly: one new journal article or location update, reviewed by an advisor
- [ ] Old-site URLs in Search Console redirect correctly (`/properties?location=…`)
