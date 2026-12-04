import { useEffect, useRef, useState } from 'react';
import { api, settled } from './api.js';

const when = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const open = (id) => { window.location.hash = `#/doc/${id}`; };

export function Dashboard({ user, onSignOut }) {
  const [documents, setDocuments] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef(null);

  const refresh = () => api.list().then(setDocuments).catch((e) => setError(e.message));
  useEffect(() => { settled().then(refresh); }, []);

  const run = async (action) => {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const importSelected = (event) => {
    const file = event.target.files[0];
    event.target.value = ''; // allow choosing the same file again
    if (!file) return;
    if (!/\.(txt|md|docx)$/i.test(file.name)) return setError('Unsupported file type. Use .txt, .md, .docx');
    if (file.size > 2 * 1024 * 1024) return setError('File is larger than 2 MB');
    run(async () => open((await api.importFile(file)).id));
  };

  const remove = (doc) => {
    if (!window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;
    run(async () => { await api.remove(doc.id); await refresh(); });
  };

  const section = (heading, items, emptyText) => (
    <section>
      <h2>{heading}</h2>
      {items.length === 0 && <p className="muted">{emptyText}</p>}
      <ul className="documents">
        {items.map((doc) => (
          <li key={doc.id}>
            <a href={`#/doc/${doc.id}`}>
              <strong>{doc.title}</strong>
              <span className="muted small">
                {doc.role === 'owner' ? 'You own this' : `Owned by ${doc.ownerName}`} · Edited {when(doc.updatedAt)}
              </span>
            </a>
            <span className={`badge ${doc.role}`}>{doc.role === 'owner' ? 'Owner' : doc.role === 'editor' ? 'Can edit' : 'View only'}</span>
            {doc.role === 'owner' && <button className="link danger" onClick={() => remove(doc)}>Delete</button>}
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <>
      <header className="bar">
        <strong>Ajaia Docs</strong>
        <span className="spacer" />
        <span className="muted">{user.name}</span>
        <button onClick={onSignOut}>Sign out</button>
      </header>
      <main className="page">
        <div className="actions">
          <button className="primary" disabled={busy} onClick={() => run(async () => open((await api.create()).id))}>New document</button>
          <button disabled={busy} onClick={() => fileInput.current.click()}>Import file</button>
          <input ref={fileInput} type="file" accept=".txt,.md,.docx" hidden onChange={importSelected} data-testid="file-input" />
          <span className="muted small">.txt, .md or .docx, up to 2 MB. Creates a new document.</span>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {!documents ? <p className="muted">Loading…</p> : (
          <>
            {section('My documents', documents.filter((d) => d.role === 'owner'), 'No documents yet. Create or import one.')}
            {section('Shared with me', documents.filter((d) => d.role !== 'owner'), 'Nothing has been shared with you.')}
          </>
        )}
      </main>
    </>
  );
}
