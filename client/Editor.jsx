import { useEffect, useRef, useState } from 'react';
import { sanitizeHtml } from '../shared/sanitize.js';
import { api, track } from './api.js';
import { ShareDialog } from './ShareDialog.jsx';
import { Toolbar } from './Toolbar.jsx';

const AUTOSAVE_MS = 800;
const LABELS = { saved: 'All changes saved', unsaved: 'Unsaved changes', saving: 'Saving…', error: 'Not saved', conflict: 'Not saved: conflict' };

export function Editor({ id, users, user }) {
  const [doc, setDoc] = useState(null);
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('saved');
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState(false);
  const body = useRef(null);
  // Save state lives in a ref so timers and unmount always see current values.
  const state = useRef({ title: '', content: '', version: 0, dirty: false, blocked: false, inFlight: null, timer: null });

  const save = () => {
    const s = state.current;
    clearTimeout(s.timer);
    if (s.inFlight) return s.inFlight; // the loop below picks up newer edits
    if (!s.dirty || s.blocked) return Promise.resolve();
    s.inFlight = track((async () => {
      try {
        // One request at a time, so each carries the version returned by the last.
        while (s.dirty) {
          s.dirty = false;
          setStatus('saving');
          const result = await api.update(id, { title: s.title, content: s.content, version: s.version });
          s.version = result.version;
        }
        setStatus('saved');
        setError('');
      } catch (e) {
        s.dirty = true;
        s.blocked = e.status === 409 || e.status === 403 || e.status === 404;
        setStatus(e.status === 409 ? 'conflict' : 'error');
        setError(e.message);
      } finally {
        s.inFlight = null;
      }
    })());
    return s.inFlight;
  };

  const changed = (patch) => {
    const s = state.current;
    Object.assign(s, patch, { dirty: true });
    if (!s.blocked) setStatus('unsaved');
    clearTimeout(s.timer);
    s.timer = setTimeout(save, AUTOSAVE_MS);
  };

  useEffect(() => {
    api.get(id).then((loaded) => {
      Object.assign(state.current, { title: loaded.title, content: loaded.content, version: loaded.version });
      setTitle(loaded.title);
      setDoc(loaded);
    }).catch((e) => setError(e.message));

    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        save();
      }
    };
    const onUnload = (event) => {
      if (state.current.dirty || state.current.inFlight) event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onUnload);
      save(); // leaving the editor flushes pending edits
    };
  }, []);

  // The editable area is uncontrolled: set its HTML once, then let the browser own it.
  useEffect(() => {
    if (!doc) return;
    body.current.innerHTML = sanitizeHtml(doc.content);
    document.execCommand('defaultParagraphSeparator', false, 'p');
  }, [doc]);

  const onInput = () => changed({ content: body.current.innerHTML });

  const onPaste = (event) => {
    const html = event.clipboardData.getData('text/html');
    if (!html) return; // plain text pastes natively
    event.preventDefault();
    document.execCommand('insertHTML', false, sanitizeHtml(html));
  };

  const saveAsCopy = async () => {
    const s = state.current;
    try {
      const copy = await api.create({ title: `${s.title.slice(0, 110)} (copy)`, content: s.content });
      s.dirty = false;
      window.location.hash = `#/doc/${copy.id}`;
    } catch (e) {
      setError(e.message);
    }
  };

  const discardAndReload = () => {
    state.current.dirty = false;
    window.location.reload();
  };

  if (!doc) {
    return (
      <main className="page">
        <a href="#/">← All documents</a>
        {error ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>}
      </main>
    );
  }

  const canEdit = doc.role !== 'viewer';
  return (
    <>
      <div className="sticky">
        <header className="bar">
          <a href="#/">← All documents</a>
          <input
            className="title"
            aria-label="Document title"
            value={title}
            maxLength={120}
            readOnly={!canEdit}
            onChange={(e) => {
              setTitle(e.target.value);
              if (e.target.value.trim()) changed({ title: e.target.value });
            }}
            onBlur={() => { if (!title.trim()) setTitle(state.current.title); }}
            onKeyDown={(e) => { if (e.key === 'Enter') body.current.focus(); }}
          />
          <span className="spacer" />
          {canEdit && <span className={`status ${status}`} role="status">{LABELS[status]}</span>}
          {canEdit && <button onClick={save}>Save</button>}
          {doc.role === 'owner' && <button className="primary" onClick={() => setSharing(true)}>Share</button>}
        </header>
        {canEdit && <Toolbar target={body} onChange={onInput} />}
      </div>
      <main className="page">
        {doc.role !== 'owner' && (
          <p className="notice">
            Shared by {doc.ownerName}. {canEdit ? `You (${user.name}) can edit.` : 'You have view-only access.'}
          </p>
        )}
        {status === 'conflict' && (
          <div className="notice warning" role="alert">
            Someone else saved this document after you opened it. Your text is still here.
            <button onClick={saveAsCopy}>Save mine as a copy</button>
            <button onClick={discardAndReload}>Discard mine and reload</button>
          </div>
        )}
        {error && status !== 'conflict' && <p className="error" role="alert">{error}</p>}
        <div
          ref={body}
          className="sheet"
          contentEditable={canEdit}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Document body"
          onInput={onInput}
          onPaste={onPaste}
        />
      </main>
      {sharing && <ShareDialog id={id} users={users.filter((u) => u.id !== user.id)} onClose={() => setSharing(false)} />}
    </>
  );
}
