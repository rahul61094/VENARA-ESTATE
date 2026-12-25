// Local test server: serves dist/ and runs the real enquiry function with a
// file-backed store, so forms can be tested end to end without Netlify.
// Usage: node scripts/local-server.mjs [port]
import http from 'node:http';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createHandler } from '../netlify/functions/enquiry.mjs';

const DIST = new URL('../dist/', import.meta.url).pathname;
const STORE_DIR = new URL('../.local-leads/', import.meta.url).pathname;
await mkdir(STORE_DIR, { recursive: true });
const keyPath = (k) => join(STORE_DIR, encodeURIComponent(k) + '.json');
const fileStore = {
  get: async (k) => (existsSync(keyPath(k)) ? JSON.parse(await readFile(keyPath(k), 'utf8')) : null),
  setJSON: async (k, v) => { await mkdir(STORE_DIR, { recursive: true }); await writeFile(keyPath(k), JSON.stringify(v, null, 2)); },
  list: async () => ({ blobs: (await readdir(STORE_DIR)).map((f) => ({ key: decodeURIComponent(f.replace(/\.json$/, '')) })) }),
};
const handler = createHandler(() => fileStore);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain', '.yml': 'text/yaml' };

const port = Number(process.argv[2] || 4321);
http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname === '/api/enquiry') {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await handler(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), { ip: req.socket.remoteAddress });
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text()); return;
  }
  let p = join(DIST, decodeURIComponent(url.pathname));
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p) && !url.pathname.endsWith('/') && existsSync(join(p, 'index.html'))) { res.writeHead(301, { Location: url.pathname + '/' + url.search }); res.end(); return; }
  if (!existsSync(p)) { res.writeHead(404, { 'Content-Type': types['.html'] }); res.end(await readFile(join(DIST, '404.html'))); return; }
  res.writeHead(200, { 'Content-Type': types[extname(p)] || 'application/octet-stream' });
  res.end(await readFile(p));
}).listen(port, () => console.log(`Local server on http://localhost:${port}`));
