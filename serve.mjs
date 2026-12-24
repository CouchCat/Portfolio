// Local preview: node serve.mjs, then open http://127.0.0.1:4322
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.ttf': 'font/ttf', '.pdf': 'application/pdf', '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};

createServer(async (req, res) => {
  const fail = (code) => res.writeHead(code, { 'Content-Type': 'text/plain' }).end(String(code));
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405);
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    if (path.includes('\0') || path.split(/[\\/]/).some((part) => part.startsWith('.'))) return fail(404);
    let file = resolve(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) return fail(404);
    let info = await stat(file);
    if (info.isDirectory()) {
      if (!path.endsWith('/')) return res.writeHead(302, { Location: `${url.pathname}/${url.search}` }).end();
      file = join(file, 'index.html');
      info = await stat(file);
    }
    res.writeHead(200, {
      'Content-Type': types[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': info.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch {
    fail(404);
  }
}).listen(4322, '127.0.0.1', () => console.log('http://127.0.0.1:4322'));
