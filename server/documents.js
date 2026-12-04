// All document and sharing rules live here, so access control has one home.
import { randomUUID } from 'node:crypto';
import { sanitizeHtml } from '../shared/sanitize.js';
import { HttpError } from './errors.js';

const MAX_TITLE = 120;
const MAX_CONTENT = 1_000_000;

function cleanTitle(title) {
  if (typeof title !== 'string' || !title.trim()) throw new HttpError(400, 'Title cannot be empty');
  if (title.trim().length > MAX_TITLE) throw new HttpError(400, `Title is limited to ${MAX_TITLE} characters`);
  return title.trim();
}

function cleanContent(content) {
  if (typeof content !== 'string') throw new HttpError(400, 'Content must be a string');
  if (content.length > MAX_CONTENT) throw new HttpError(413, 'Document is too large');
  return sanitizeHtml(content);
}

// Returns the row plus the caller's role. Users without access get the same 404
// as a missing document, so ids cannot be probed.
function load(db, userId, id) {
  const row = db.prepare(`
    SELECT d.*, u.name AS owner_name,
           CASE WHEN d.owner_id = ? THEN 'owner' ELSE s.role END AS role
    FROM documents d
    JOIN users u ON u.id = d.owner_id
    LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = ?
    WHERE d.id = ?
  `).get(userId, userId, id);
  if (!row || !row.role) throw new HttpError(404, 'Document not found');
  return row;
}

const summary = (row) => ({
  id: row.id,
  title: row.title,
  role: row.role,
  ownerName: row.owner_name,
  version: row.version,
  updatedAt: row.updated_at,
});

const full = (row) => ({ ...summary(row), content: row.content });

export function listDocuments(db, userId) {
  return db.prepare(`
    SELECT d.id, d.title, d.version, d.updated_at, u.name AS owner_name,
           CASE WHEN d.owner_id = ? THEN 'owner' ELSE s.role END AS role
    FROM documents d
    JOIN users u ON u.id = d.owner_id
    LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = ?
    WHERE d.owner_id = ? OR s.user_id IS NOT NULL
    ORDER BY d.updated_at DESC
  `).all(userId, userId, userId).map(summary);
}

export const getDocument = (db, userId, id) => full(load(db, userId, id));

export function createDocument(db, userId, { title = 'Untitled document', content = '' } = {}) {
  const id = randomUUID();
  const now = Date.now();
  db.prepare('INSERT INTO documents (id, owner_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, userId, cleanTitle(title), cleanContent(content), now, now);
  return getDocument(db, userId, id);
}

// Optimistic concurrency: the caller states which version it edited. A stale
// version is rejected instead of silently overwriting someone else's work.
export function updateDocument(db, userId, id, { title, content, version }) {
  const row = load(db, userId, id);
  if (row.role === 'viewer') throw new HttpError(403, 'You have view-only access');
  if (!Number.isInteger(version)) throw new HttpError(400, 'version is required');
  if (version !== row.version) {
    throw new HttpError(409, 'This document changed since you opened it', { currentVersion: row.version });
  }
  const nextTitle = title === undefined ? row.title : cleanTitle(title);
  const nextContent = content === undefined ? row.content : cleanContent(content);
  db.prepare('UPDATE documents SET title = ?, content = ?, version = version + 1, updated_at = ? WHERE id = ?')
    .run(nextTitle, nextContent, Date.now(), id);
  return getDocument(db, userId, id);
}

function requireOwner(db, userId, id) {
  if (load(db, userId, id).role !== 'owner') throw new HttpError(403, 'Only the owner can do this');
}

export function deleteDocument(db, userId, id) {
  requireOwner(db, userId, id);
  db.prepare('DELETE FROM documents WHERE id = ?').run(id);
}

export function listShares(db, userId, id) {
  requireOwner(db, userId, id);
  return db.prepare(`
    SELECT u.id AS userId, u.name, u.email, s.role
    FROM shares s JOIN users u ON u.id = s.user_id
    WHERE s.document_id = ? ORDER BY u.name
  `).all(id);
}

export function shareDocument(db, userId, id, { email, role }) {
  requireOwner(db, userId, id);
  if (!['viewer', 'editor'].includes(role)) throw new HttpError(400, 'Role must be viewer or editor');
  const target = db.prepare('SELECT id FROM users WHERE email = ?').get(String(email ?? '').trim().toLowerCase());
  if (!target) throw new HttpError(404, 'No user with that email');
  if (target.id === userId) throw new HttpError(400, 'You already own this document');
  db.prepare(`
    INSERT INTO shares (document_id, user_id, role) VALUES (?, ?, ?)
    ON CONFLICT (document_id, user_id) DO UPDATE SET role = excluded.role
  `).run(id, target.id, role);
  return listShares(db, userId, id);
}

export function revokeShare(db, userId, id, targetId) {
  requireOwner(db, userId, id);
  db.prepare('DELETE FROM shares WHERE document_id = ? AND user_id = ?').run(id, targetId);
  return listShares(db, userId, id);
}
