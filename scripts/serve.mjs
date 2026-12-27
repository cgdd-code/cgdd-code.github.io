// Lokale Vorschau von dist/, nur auf diesem Rechner erreichbar.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
export const serve = (port = 0) => new Promise((ok) => {
  const s = createServer(async (q, a) => {
    let p = path.join(dist, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)));
    if (!p.startsWith(dist)) { a.writeHead(403).end(); return; }
    if (!path.extname(p)) p = path.join(p, 'index.html');
    try { const b = await readFile(p); a.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }).end(b); }
    catch { a.writeHead(404, { 'content-type': types['.html'] }).end(await readFile(path.join(dist, '404.html')).catch(() => '404')); }
  });
  s.listen(port, '127.0.0.1', () => ok(s));
});
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await serve(Number(process.env.PORT) || 4173); console.log(`Vorschau: http://127.0.0.1:${s.address().port}/`); }
