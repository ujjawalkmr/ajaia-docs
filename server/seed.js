import { createDocument, shareDocument } from './documents.js';

// On an empty database, give reviewers something that already demonstrates sharing.
export function seedWelcomeDocument(db) {
  if (db.prepare('SELECT 1 FROM documents LIMIT 1').get()) return;
  const id = (email) => db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
  const owner = id('asha@example.com');
  const doc = createDocument(db, owner, {
    title: 'Welcome to Ajaia Docs',
    content:
      '<h1>Welcome</h1><p>Asha owns this document. Ben can <strong>edit</strong> it and Chen can <em>view</em> it.</p>' +
      '<h2>Try this</h2><ol><li>Format some text</li><li>Refresh the page</li><li>Sign in as Ben in a private window</li></ol>',
  });
  shareDocument(db, owner, doc.id, { email: 'ben@example.com', role: 'editor' });
  shareDocument(db, owner, doc.id, { email: 'chen@example.com', role: 'viewer' });
}
