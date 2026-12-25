// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync, readdirSync } from 'node:fs';

const SITE = process.env.PUBLIC_SITE_URL || 'https://www.venaraestate.com';

// Pages that must never appear in the XML sitemap:
// utility pages, the TV presentation view, demo listings, and sold/rented
// listings (kept live for visitors but removed from search over time).
function excludedPropertySlugs() {
  const dir = new URL('./src/content/properties/', import.meta.url);
  const out = new Set();
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.md')) continue;
    const raw = readFileSync(new URL(f, dir), 'utf8');
    const fm = raw.split('---')[1] || '';
    const status = (fm.match(/^status:\s*["']?([\w-]+)/m) || [])[1];
    const demo = /^demo:\s*true/m.test(fm);
    if (demo || ['sold', 'rented', 'inactive', 'draft'].includes(status || '')) {
      out.add(f.replace(/\.md$/, ''));
    }
  }
  return out;
}
const excluded = excludedPropertySlugs();

export default defineConfig({
  site: SITE,
  trailingSlash: 'always',
  build: { format: 'directory' },
  compressHTML: true,
  integrations: [
    sitemap({
      filter: (page) => {
        const path = new URL(page).pathname;
        if (/^\/(presentation|admin|thank-you|404)\//.test(path)) return false;
        const m = path.match(/^\/property\/([^/]+)\/$/);
        if (m && excluded.has(m[1])) return false;
        return true;
      },
    }),
  ],
});
