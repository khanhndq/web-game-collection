// Xem thử bản xuất tĩnh (thư mục out/) đúng như GitHub Pages phục vụ: đường dẫn con, /trang → 301 → /trang/, trang 404.
// Chạy: pnpm build && pnpm start   (thử đường dẫn con: NEXT_PUBLIC_BASE_PATH=/web-game-collection cho cả hai lệnh)
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../out', import.meta.url)));
const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
const port = Number(process.env.PORT ?? 3000);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

if (!existsSync(root)) {
  console.error('Chưa có thư mục out/. Chạy "pnpm build" trước.');
  process.exit(1);
}

const send = (res, status, file) => {
  res.writeHead(status, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
};

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let path = decodeURIComponent(url.pathname);
  if (base) {
    if (path === base) {
      res.writeHead(301, { Location: `${base}/` }).end();
      return;
    }
    if (!path.startsWith(`${base}/`)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end(`Site nằm dưới ${base}/`);
      return;
    }
    path = path.slice(base.length);
  }
  const file = join(root, normalize(path));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  const stat = existsSync(file) ? statSync(file) : null;
  if (stat?.isDirectory()) {
    if (!path.endsWith('/')) {
      res.writeHead(301, { Location: `${base}${path}/${url.search}` }).end();
      return;
    }
    const index = join(file, 'index.html');
    if (existsSync(index)) return send(res, 200, index);
  } else if (stat) {
    return send(res, 200, file);
  }
  send(res, 404, join(root, '404.html'));
}).listen(port, () => console.log(`Bản xuất tĩnh: http://localhost:${port}${base}/`));
