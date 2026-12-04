import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import * as docs from './documents.js';
import { HttpError } from './errors.js';
import { importFile, MAX_UPLOAD_BYTES } from './importers.js';

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const STATIC = { '/': 'index.html', '/app.js': 'app.js', '/styles.css': 'styles.css' };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      // Keep draining an oversized body so the client can still read the 413.
      if (size <= limit) chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > limit) reject(new HttpError(413, 'Upload is too large'));
      else resolve(Buffer.concat(chunks));
    });
    req.on('error', reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req, MAX_JSON_BYTES);
  let value;
  try {
    value = raw.length ? JSON.parse(raw.toString('utf8')) : {};
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Expected a JSON object');
  return value;
}

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

const sessionToken = (req) => req.headers.cookie?.match(/(?:^|;\s*)session=([a-f0-9]+)/)?.[1];

const cookie = (req, value, maxAge) => {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
};

export function createApp({ db, publicDir }) {
  const currentUser = (req) => {
    const token = sessionToken(req);
    const user = token && db.prepare(`
      SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > ?
    `).get(token, Date.now());
    if (!user) throw new HttpError(401, 'Please sign in');
    return user;
  };

  async function api(req, res, url) {
    const method = req.method;
    const path = url.pathname;

    // A custom header cannot be sent cross-origin without CORS approval (CSRF guard).
    if (method !== 'GET' && req.headers['x-requested-with'] !== 'fetch') {
      throw new HttpError(403, 'Missing X-Requested-With header');
    }

    if (method === 'GET' && path === '/api/health') return send(res, 200, { ok: true });
    if (method === 'GET' && path === '/api/users') {
      return send(res, 200, db.prepare('SELECT id, name, email FROM users ORDER BY id').all());
    }
    if (method === 'POST' && path === '/api/session') {
      // Mocked auth: pick a seeded account, no password. See README.
      const { email } = await readJson(req);
      const user = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(String(email ?? ''));
      if (!user) throw new HttpError(401, 'Unknown user');
      const token = randomBytes(32).toString('hex');
      db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
        .run(token, user.id, Date.now() + SESSION_MS);
      return send(res, 200, user, { 'Set-Cookie': cookie(req, token, SESSION_MS / 1000) });
    }
    if (method === 'DELETE' && path === '/api/session') {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(sessionToken(req) ?? '');
      return send(res, 204, undefined, { 'Set-Cookie': cookie(req, '', 0) });
    }

    const user = currentUser(req);
    if (method === 'GET' && path === '/api/session') return send(res, 200, user);

    if (path === '/api/documents') {
      if (method === 'GET') return send(res, 200, docs.listDocuments(db, user.id));
      if (method === 'POST') return send(res, 201, docs.createDocument(db, user.id, await readJson(req)));
    }
    if (method === 'POST' && path === '/api/import') {
      const filename = url.searchParams.get('filename') ?? '';
      const file = importFile(filename, await readBody(req, MAX_UPLOAD_BYTES));
      return send(res, 201, docs.createDocument(db, user.id, file));
    }

    const match = path.match(/^\/api\/documents\/([\w-]+)(\/shares(?:\/(\d+))?)?$/);
    if (match) {
      const [, id, shares, targetId] = match;
      if (!shares) {
        if (method === 'GET') return send(res, 200, docs.getDocument(db, user.id, id));
        if (method === 'PATCH') return send(res, 200, docs.updateDocument(db, user.id, id, await readJson(req)));
        if (method === 'DELETE') {
          docs.deleteDocument(db, user.id, id);
          return send(res, 204);
        }
      } else if (!targetId) {
        if (method === 'GET') return send(res, 200, docs.listShares(db, user.id, id));
        if (method === 'POST') return send(res, 200, docs.shareDocument(db, user.id, id, await readJson(req)));
      } else if (method === 'DELETE') {
        return send(res, 200, docs.revokeShare(db, user.id, id, Number(targetId)));
      }
    }
    throw new HttpError(404, 'Not found');
  }

  async function serveStatic(res, url) {
    const file = STATIC[url.pathname];
    if (!file) {
      res.writeHead(404).end('Not found');
      return;
    }
    const body = await readFile(join(publicDir, file));
    res.writeHead(200, {
      'Content-Type': `${TYPES[extname(file)]}; charset=utf-8`,
      'Content-Security-Policy': "default-src 'self'; style-src 'self'; img-src 'self' data:",
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  }

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else await serveStatic(res, url);
    } catch (error) {
      if (error instanceof HttpError) {
        send(res, error.status, { error: error.message, ...error.details });
      } else {
        console.error(error);
        send(res, 500, { error: 'Something went wrong' });
      }
    }
  });
}
