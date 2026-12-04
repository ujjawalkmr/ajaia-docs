# Architecture note

## Shape

React single-page app → JSON API (Node `http`) → SQLite. One process serves both.

| Path | Responsibility |
| --- | --- |
| `client/` | Sign-in, document list, editor, share dialog |
| `server/app.js` | Routing, sessions, request limits, headers |
| `server/documents.js` | All access rules and document logic |
| `server/importers.js`, `server/docx.js` | File → HTML |
| `shared/sanitize.js` | HTML allowlist, used on server and client |

Data: `users`, `sessions`, `documents(owner_id, content, version)`, `shares(document_id, user_id, role)`.

## What I prioritised

1. **Not losing work.** Debounced autosave, one save in flight at a time, flush on leaving the editor,
   a warning on tab close, and a version check so a stale save gets `409` instead of overwriting.
2. **Access rules enforced on the server.** One `load()` function resolves the caller's role.
   No access returns `404`, the same as a missing document.
3. **Safe stored HTML.** Content is rebuilt from an allowlist with all attributes dropped, backed by a
   Content Security Policy.
4. **A small system** that is quick to run and review.

## Key decisions and tradeoffs

| Decision | Why | Cost / what I would do next |
| --- | --- | --- |
| HTML as the stored format | Preserves structure, simple to render and import into | A JSON document model is better for collaboration |
| `contentEditable` + `execCommand` | Covers the required formatting with no editor library | Deprecated API, browser quirks; move to TipTap/ProseMirror |
| Own sanitiser and `.docx` reader | Package installs were unavailable while building | Narrow coverage; replace with maintained libraries (DOMPurify with a server DOM, mammoth) after review |
| `node:sqlite` | No database service or native build step | Single instance; Postgres to scale out |
| Mocked sign-in | The assignment allows it; effort went to sharing logic | Real authentication before any real use |
| Version check, not real-time sync | Predictable and testable in the timebox | CRDT or OT for live co-editing |

## Deliberately left out

Real-time cursors, comments, version history, export, public links, invitations for new users, and nested lists.

## Next 2–4 hours

TipTap with a JSON model, a committed lockfile and CI, export to Markdown, refresh-on-focus, and a browser test in the suite.
