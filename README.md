# Ajaia Docs

A lightweight collaborative document editor: rich-text editing, file import, sharing with roles, and persistence.

**Live URL:** _TODO: add after deploying_

## Run locally

Needs **Node.js 22.13 or newer** (uses the built-in `node:sqlite`; its "experimental" warning is expected).

```bash
npm install
npm run build
npm start          # http://localhost:3000
npm test
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `DATABASE_PATH` | `data/app.db` | SQLite file |

## Demo accounts

Sign-in is **mocked**: pick an account, no password. Anyone with the URL can use any account, so do not store real data.

| User | Email |
| --- | --- |
| Asha Rao | asha@example.com |
| Ben Carter | ben@example.com |
| Chen Li | chen@example.com |

An empty database is seeded with a welcome document owned by Asha (Ben can edit, Chen can view).
To act as two users at once, use a normal window and a private window.

## What works

- Create, rename, edit, delete; autosave plus Save button and Ctrl/⌘+S
- Bold, italic, underline, H1–H3, bulleted and numbered lists, undo/redo
- Import **`.txt`, `.md`, `.docx` only, max 2 MB**, as a new document
- Share by email as editor or viewer; change role; remove access
- "My documents" and "Shared with me" lists with role badges
- Stale saves are rejected; you can keep your text as a copy

## Known limitations

- No real-time collaboration. Others see changes when they reopen or reload.
- Conflicts are detected, not merged.
- Links, images, tables, colours and fonts are removed. Table text is kept.
- `.docx` import flattens nested lists and ignores formatting that comes only from custom styles.
- Pasting from apps that express bold or italic with CSS (for example Google Docs) loses that styling.

## Deploy (Render)

1. Push this folder to a GitHub repository.
2. In Render, create a new **Blueprint** from the repository. It reads `render.yaml`.
3. Open the URL, run through the demo flow, then add the URL above.

`render.yaml` uses a paid plan because Render's free web services lose local files, including SQLite,
on every restart, redeploy or spin-down (they spin down after 15 idle minutes).
See https://render.com/docs/free. To use the free plan anyway, delete the `disk` block, set `plan: free`,
and tell reviewers that data resets. Any host that runs the `Dockerfile` with a volume at `/data` also works.
