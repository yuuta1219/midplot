// ブラウザ用のローカルサーバー（127.0.0.1 だけで待つ）
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import * as store from './store.mjs';
import { ACTS, BEATS } from './beats.mjs';

const WEB = path.join(import.meta.dirname, '..', 'web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

export const DEFAULT_PORT = Number(process.env.MIDPLOT_PORT || 4545);

function send(res, code, data) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new Error('大きすぎる');
  }
  return raw ? JSON.parse(raw) : {};
}

export function startServer({ port = DEFAULT_PORT } = {}) {
  const clients = new Set();
  fs.mkdirSync(store.storiesDir(), { recursive: true });

  // ファイルが変わったら（Claude が直したときなど）ブラウザに知らせる
  let timer = null;
  const changed = new Set();
  const watcher = fs.watch(store.storiesDir(), (_ev, name) => {
    if (!name || name.startsWith('.') || !name.endsWith('.md')) return;
    changed.add(name.slice(0, -3));
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const slug of changed) {
        for (const c of clients) c.write(`data: ${JSON.stringify({ slug })}\n\n`);
      }
      changed.clear();
    }, 80);
  });

  const server = http.createServer(async (req, res) => {
    try {
      // DNS リバインディング対策: localhost 以外の Host は断る
      const host = (req.headers.host || '').replace(/:\d+$/, '');
      if (!['localhost', '127.0.0.1'].includes(host)) return send(res, 403, { error: 'forbidden' });

      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;
      const m = p.match(/^\/api\/stories\/([^/]+)(?:\/(info|beats)(?:\/([^/]+))?)?$/);

      if (p === '/api/meta' && req.method === 'GET') return send(res, 200, { acts: ACTS, beats: BEATS, dir: store.storiesDir() });
      if (p === '/api/stories' && req.method === 'GET') return send(res, 200, store.listStories());
      if (p === '/api/stories' && req.method === 'POST') {
        const b = await readJson(req);
        return send(res, 200, store.createStory(b.slug, b.title, b.logline));
      }
      if (p === '/api/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        res.write(': ok\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      if (m) {
        const slug = decodeURIComponent(m[1]);
        if (!m[2] && req.method === 'GET') return send(res, 200, store.readStory(slug));
        if (m[2] === 'info' && req.method === 'PUT') return send(res, 200, store.updateInfo(slug, await readJson(req)));
        if (m[2] === 'beats' && m[3] && req.method === 'PUT') {
          const b = await readJson(req);
          return send(res, 200, store.updateBeat(slug, decodeURIComponent(m[3]), b.text, b.mode));
        }
      }

      if (req.method === 'GET' && !p.startsWith('/api/')) {
        const name = p === '/' ? 'index.html' : path.basename(p);
        const file = path.join(WEB, name);
        if (fs.existsSync(file) && TYPES[path.extname(file)]) {
          res.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'cache-control': 'no-cache' });
          return res.end(fs.readFileSync(file));
        }
      }
      send(res, 404, { error: 'not found' });
    } catch (e) {
      send(res, 400, { error: e.message });
    }
  });

  server.on('close', () => { watcher.close(); for (const c of clients) c.end(); });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}
