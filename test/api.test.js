import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db.js';

const dir = mkdtempSync(join(tmpdir(), 'docs-test-'));
const dbPath = join(dir, 'test.db');
let server;
let base;
let db;

async function start() {
  db = openDatabase(dbPath);
  server = createApp({ db, publicDir: dir });
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}/api`;
}
async function stop() {
  await new Promise((resolve) => server.close(resolve));
  db.close();
}

before(start);
after(async () => {
  await stop();
  rmSync(dir, { recursive: true, force: true });
});

async function signIn(email) {
  let cookie = '';
  const call = async (method, path, { json, body } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'X-Requested-With': 'fetch', Cookie: cookie },
      body: json ? JSON.stringify(json) : body,
    });
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return { status: res.status, data: res.status === 204 ? null : await res.json() };
  };
  assert.equal((await call('POST', '/session', { json: { email } })).status, 200);
  return call;
}

test('sharing: access is granted, limited by role, and revocable', async () => {
  const asha = await signIn('asha@example.com');
  const ben = await signIn('ben@example.com');
  const chen = await signIn('chen@example.com');
  const { data: doc } = await asha('POST', '/documents', { json: { title: 'Plan', content: '<h1>Q1</h1>' } });
  const path = `/documents/${doc.id}`;

  assert.equal((await ben('GET', path)).status, 404);

  const shared = await asha('POST', `${path}/shares`, { json: { email: 'ben@example.com', role: 'viewer' } });
  assert.equal(shared.status, 200);
  assert.equal((await ben('GET', path)).data.role, 'viewer');
  assert.equal((await ben('GET', '/documents')).data.find((d) => d.id === doc.id).ownerName, 'Asha Rao');
  assert.equal((await ben('PATCH', path, { json: { content: 'x', version: 1 } })).status, 403);

  await asha('POST', `${path}/shares`, { json: { email: 'ben@example.com', role: 'editor' } });
  assert.equal((await ben('PATCH', path, { json: { content: '<p>from Ben</p>', version: 1 } })).status, 200);
  assert.equal((await ben('DELETE', path)).status, 403);
  assert.equal((await ben('POST', `${path}/shares`, { json: { email: 'chen@example.com', role: 'editor' } })).status, 403);
  assert.equal((await chen('GET', path)).status, 404);

  await asha('DELETE', `${path}/shares/${shared.data[0].userId}`);
  assert.equal((await ben('GET', path)).status, 404);
});

test('a stale save is rejected and does not overwrite newer content', async () => {
  const asha = await signIn('asha@example.com');
  const { data: doc } = await asha('POST', '/documents', { json: {} });
  const path = `/documents/${doc.id}`;
  assert.equal((await asha('PATCH', path, { json: { content: '<p>first</p>', version: 1 } })).status, 200);
  const stale = await asha('PATCH', path, { json: { content: '<p>second</p>', version: 1 } });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.currentVersion, 2);
  assert.equal((await asha('GET', path)).data.content, '<p>first</p>');
});

test('formatting and title survive a server restart', async () => {
  let asha = await signIn('asha@example.com');
  const content = '<h2>Notes</h2><p><strong>b</strong> <em>i</em> <u>u</u></p><ul><li>one</li></ul><ol><li>two</li></ol>';
  const { data: doc } = await asha('POST', '/documents', { json: { title: 'Keep me', content } });
  await stop();
  await start();
  asha = await signIn('asha@example.com');
  const { data } = await asha('GET', `/documents/${doc.id}`);
  assert.equal(data.title, 'Keep me');
  assert.equal(data.content, content);
});

test('import creates a document, and bad input gets clear errors', async () => {
  const asha = await signIn('asha@example.com');
  const ok = await asha('POST', '/import?filename=notes.md', { body: '# Hi\n\n- **a**\n' });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.title, 'notes');
  assert.equal(ok.data.content, '<h1>Hi</h1><ul><li><strong>a</strong></li></ul>');

  assert.equal((await asha('POST', '/import?filename=a.pdf', { body: 'x' })).status, 415);
  assert.equal((await asha('POST', '/import?filename=a.txt', { body: '' })).status, 400);
  assert.equal((await asha('POST', '/import?filename=a.docx', { body: 'not a zip' })).status, 400);
  assert.equal((await asha('POST', '/import?filename=a.txt', { body: 'x'.repeat(2 * 1024 * 1024 + 1) })).status, 413);
  assert.equal((await asha('POST', '/documents', { json: { title: '   ' } })).status, 400);
});

test('requests without a session or CSRF header are refused', async () => {
  assert.equal((await fetch(`${base}/documents`)).status, 401);
  assert.equal((await fetch(`${base}/session`, { method: 'POST', body: '{}' })).status, 403);
});
