import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

export function ShareDialog({ id, users, onClose }) {
  const [shares, setShares] = useState([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('editor');
  const [error, setError] = useState('');
  const dialog = useRef(null);

  useEffect(() => {
    dialog.current.showModal();
    api.shares(id).then(setShares).catch((e) => setError(e.message));
  }, []);

  const run = (promise) => {
    setError('');
    return promise.then(setShares).then(() => true).catch((e) => { setError(e.message); return false; });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (await run(api.share(id, { email, role }))) setEmail('');
  };

  return (
    <dialog ref={dialog} onClose={onClose}>
      <h2>Share document</h2>
      <form onSubmit={submit}>
        <input type="email" required list="people" placeholder="Email address" aria-label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
        <datalist id="people">{users.map((u) => <option key={u.id} value={u.email}>{u.name}</option>)}</datalist>
        <select aria-label="Access level" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="editor">Can edit</option>
          <option value="viewer">View only</option>
        </select>
        <button className="primary">Share</button>
      </form>
      <p className="muted small">Demo accounts: {users.map((u) => u.email).join(', ')}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="people">
        {shares.length === 0 && <li className="muted">Only you have access.</li>}
        {shares.map((s) => (
          <li key={s.userId}>
            <span>{s.name} <span className="muted small">{s.email}</span></span>
            <span className={`badge ${s.role}`}>{s.role === 'editor' ? 'Can edit' : 'View only'}</span>
            <button className="link danger" onClick={() => run(api.revoke(id, s.userId))}>Remove</button>
          </li>
        ))}
      </ul>
      <button onClick={() => dialog.current.close()}>Done</button>
    </dialog>
  );
}
