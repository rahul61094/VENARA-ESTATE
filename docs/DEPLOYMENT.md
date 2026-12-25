# Deployment and domain guide

The site deploys to **Netlify** from a **GitHub** repository. Netlify builds the static pages, runs the enquiry function, stores leads, resizes images and issues the HTTPS certificate. The current website keeps running until you switch DNS in step 6, so nothing changes for visitors before then.

## Why Netlify and Git instead of WordPress

The audit recommended WordPress as the general-purpose option. For a launch tomorrow with no hosting access, this stack was chosen instead because it needs no server to maintain or patch, serves pre-built pages (fast and fully crawlable), gives editors a form-based admin, and has a free-to-start hosting tier. Content is stored as plain files in Git, so it can move to WordPress or another CMS later without loss.

## What you need

- A GitHub account (free) and a Netlify account (free tier is enough to start; check current plan limits for functions and bandwidth).
- Access to the DNS settings for venaraestate.com at your domain registrar.
- Optional: a Resend account for enquiry emails, a Google Tag Manager container.

## 1. Put the code on GitHub

1. Create a **private** repository, for example `venaraestate/website`.
2. Unzip the source and push it:
   ```bash
   cd venara-estate
   git init && git add . && git commit -m "Initial site"
   git branch -M main
   git remote add origin git@github.com:venaraestate/website.git
   git push -u origin main
   ```
3. In `public/admin/config.yml`, replace `OWNER/REPOSITORY` with your repository name. Commit and push.

## 2. Create the Netlify site

1. Netlify > **Add new site** > **Import an existing project** > GitHub > choose the repository.
2. Build settings are read from `netlify.toml` (build `npm run build`, publish `dist`, functions `netlify/functions`). Deploy.
3. You get a temporary address such as `venara-estate.netlify.app`. The site is fully usable there.

## 3. Environment variables

Netlify > Site configuration > **Environment variables**. See `.env.example` for descriptions.

| Variable | Required | Value |
|---|---|---|
| `LEADS_USERNAME` | Yes | A username for the leads inbox |
| `LEADS_PASSWORD` | Yes | A strong password, 12+ characters (use a password manager) |
| `IP_HASH_SALT` | Yes | Any long random string |
| `ALLOWED_ORIGINS` | Yes | `https://www.venaraestate.com,https://venaraestate.com` |
| `RESEND_API_KEY`, `LEAD_NOTIFY_TO`, `LEAD_NOTIFY_FROM` | Recommended | Email alert for every enquiry. Verify the sending domain in Resend first |
| `LEAD_WEBHOOK_URL`, `LEAD_WEBHOOK_SECRET` | Optional | Send leads to a CRM (Zoho, LeadSquared, HubSpot via Zapier/Make) |
| `PUBLIC_GTM_ID` | When ready | Your GTM container ID. Enables the consent banner |

**Never set `PUBLIC_SHOW_DEMO` on the production site.** Redeploy after changing variables (Deploys > Trigger deploy).

## 4. Test on the Netlify address before going live

1. Open every main page. Check the two property pages.
2. Submit a test enquiry from a property page, the contact page and the listing form. Use your own number.
3. Open `https://<your-site>.netlify.app/admin/leads`, sign in, and confirm all three appear. Download the CSV.
4. Confirm the notification email arrived (if configured).
5. Tap Call and WhatsApp on a phone.

## 5. Connect the content admin (Decap CMS)

1. GitHub > Settings > Developer settings > **OAuth Apps** > New. Homepage URL: your site URL. Callback URL: `https://api.netlify.com/auth/done`.
2. Netlify > Site configuration > Access & security > **OAuth** > Install provider > GitHub, paste the client ID and secret.
3. Add each editor as a collaborator on the GitHub repository (write access).
4. Visit `/admin/`, sign in with GitHub. Edits are saved as drafts, reviewed, then published; Netlify rebuilds in about one to two minutes.

## 6. Connect www.venaraestate.com (switch-over)

Do this only after step 4 passes.

1. **Record the current DNS records** at your registrar (screenshot them). This is your rollback.
2. Lower the TTL on the existing `www` and apex records to 300 seconds, and wait for the old TTL to expire.
3. Netlify > Domain management > **Add a domain** > `www.venaraestate.com` (Netlify adds the apex as a redirect).
4. At your registrar, set the records Netlify shows. Typically:
   - `www` **CNAME** `your-site.netlify.app`
   - apex `venaraestate.com` **A** record to Netlify's load balancer IP, shown in the Netlify UI (currently documented as `75.2.60.5`; use the value Netlify displays)
5. Wait for Netlify to verify DNS and issue the Let's Encrypt certificate. Turn on **Force HTTPS**.
6. Check `https://www.venaraestate.com`, `https://venaraestate.com` (should redirect to www) and an old URL such as `/properties?location=Lonavala` (should redirect to `/locations/lonavala/`).

## 7. Rollback

- **Bad content or code change:** Netlify > Deploys > pick the last good deploy > **Publish deploy**. Instant.
- **Problem after DNS switch:** restore the DNS records you recorded in step 6.1. With a 300 s TTL most visitors return to the old site within minutes.
- **Content mistake in the CMS:** every change is a Git commit; revert it on GitHub or ask your developer.

## 8. Search Console and analytics

1. Google Search Console > Add property > **Domain** `venaraestate.com` > verify with the DNS TXT record.
2. Submit `https://www.venaraestate.com/sitemap-index.xml`.
3. GTM: create a GA4 Configuration tag, and GA4 Event tags triggered by the custom events `generate_lead`, `property_enquiry`, `listing_submission`, `whatsapp_click`, `call_click`. Mark `generate_lead` as a key event in GA4.
4. Set `PUBLIC_GTM_ID`, redeploy, accept analytics in the banner, and confirm the events in GTM **Preview** mode.
5. Google Ads and Meta: import conversions from GA4 or add their tags in GTM so they fire only after consent. Update the cookie policy before adding advertising tags.
