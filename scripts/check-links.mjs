// Post-build checks over dist/: internal links and assets resolve, every page
// has a unique title and description, one H1, a canonical URL and no
// accidental placeholder text. Exits non-zero on any failure.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const SKIP = [/^\/api\//, /^\/admin\/leads/, /^\/\.netlify\//];
const PLACEHOLDER = /lorem ipsum|test blog post|TODO|TBD|\[insert|98765 43210|9876543210/i;

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const pages = walk(DIST).filter((f) => f.endsWith('.html'));
const errors = [];
const titles = new Map();
const descs = new Map();

function resolves(url) {
  const clean = decodeURI(url.split('#')[0].split('?')[0]);
  if (!clean || clean === '/') return existsSync(join(DIST, 'index.html'));
  const p = join(DIST, clean);
  if (clean.endsWith('/')) return existsSync(join(p, 'index.html'));
  return existsSync(p) || existsSync(join(p, 'index.html'));
}

for (const file of pages) {
  const rel = '/' + relative(DIST, file).replace(/index\.html$/, '');
  const html = readFileSync(file, 'utf8');
  const isUtility = /^\/(admin|presentation)\//.test(rel) || rel === '/404.html';

  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const url = m[1];
    if (!url.startsWith('/') || url.startsWith('//')) continue;
    if (SKIP.some((r) => r.test(url))) continue;
    if (!resolves(url)) errors.push(`${rel}: broken link ${url}`);
  }
  for (const m of html.matchAll(/href="#([^"]+)"/g)) {
    if (!html.includes(`id="${m[1]}"`) && m[1] !== 'enquire') errors.push(`${rel}: missing anchor #${m[1]}`);
  }
  if (rel.startsWith('/admin/')) continue;

  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  const h1s = (html.match(/<h1[\s>]/g) || []).length;
  if (!title) errors.push(`${rel}: missing <title>`);
  if (!desc) errors.push(`${rel}: missing meta description`);
  if (!/<link rel="canonical"/.test(html)) errors.push(`${rel}: missing canonical`);
  if (!isUtility && h1s !== 1) errors.push(`${rel}: expected 1 <h1>, found ${h1s}`);
  if (title && title.length > 70) errors.push(`${rel}: title over 70 chars (${title.length})`);
  if (!isUtility && desc && (desc.length < 70 || desc.length > 170)) errors.push(`${rel}: description length ${desc.length}`);
  const text = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  const ph = text.match(PLACEHOLDER);
  if (ph) errors.push(`${rel}: placeholder text found: "${ph[0]}"`);
  if (title) titles.set(title, [...(titles.get(title) || []), rel]);
  if (desc) descs.set(desc, [...(descs.get(desc) || []), rel]);
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\salt="/.test(m[0])) errors.push(`${rel}: <img> without alt`);
  }
}

for (const [t, list] of titles) if (list.length > 1) errors.push(`duplicate title "${t}" on ${list.join(', ')}`);
for (const [d, list] of descs) if (list.length > 1) errors.push(`duplicate description on ${list.join(', ')}`);

console.log(`Checked ${pages.length} HTML files.`);
if (errors.length) {
  console.error(errors.map((e) => `  ✗ ${e}`).join('\n'));
  console.error(`${errors.length} problem(s).`);
  process.exit(1);
}
console.log('  ✓ All internal links, anchors and page metadata OK.');
