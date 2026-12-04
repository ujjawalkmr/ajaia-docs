import { useEffect, useState } from 'react';
import { api } from './api.js';
import { Dashboard } from './Dashboard.jsx';
import { Editor } from './Editor.jsx';

const documentIdFromHash = () => window.location.hash.match(/^#\/doc\/([\w-]+)$/)?.[1] ?? null;

export function App() {
  const [user, setUser] = useState(undefined); // undefined = still checking
  const [users, setUsers] = useState([]);
  const [documentId, setDocumentId] = useState(documentIdFromHash);
  const [error, setError] = useState('');

  useEffect(() => {
    api.me().then(setUser).catch(() => setUser(null));
    api.users().then(setUsers).catch((e) => setError(e.message));
    const onHash = () => setDocumentId(documentIdFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (user === undefined) return <p className="center muted">Loading…</p>;

  if (!user) {
    return (
      <main className="login">
        <h1>Ajaia Docs</h1>
        <p className="muted">Demo sign-in: choose a seeded account. No password.</p>
        {users.map((u) => (
          <button key={u.id} className="account" onClick={() => api.signIn(u.email).then(setUser).catch((e) => setError(e.message))}>
            <strong>{u.name}</strong>
            <span className="muted">{u.email}</span>
          </button>
        ))}
        <p className="muted small">To try sharing, sign in as a second user in a private window.</p>
        {error && <p className="error" role="alert">{error}</p>}
      </main>
    );
  }

  if (documentId) return <Editor key={documentId} id={documentId} users={users} user={user} />;

  const signOut = async () => {
    await api.signOut().catch(() => {});
    window.location.hash = '';
    setUser(null);
  };
  return <Dashboard user={user} onSignOut={signOut} />;
}
