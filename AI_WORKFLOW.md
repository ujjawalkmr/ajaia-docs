# AI workflow note

> Draft prepared by the AI tool from what happened in the build session.
> Edit it so it reflects your own involvement before submitting, and delete this box.

## Tools

Claude (agentic coding session). Add any others you use.

## Where AI materially sped things up

Claude wrote the first version of the server, React UI, tests, deployment files and these documents from the
assignment brief, and drove the app in a headless browser to check it.

## Output that was changed or rejected during the session

- **Lists were saved wrongly.** The browser produced `<p><ul>…</ul></p>`, which reopened with stray blank
  lines. Unit tests passed; a browser run exposed it. The sanitiser now unwraps it, with a regression test.
- **Risky regular expressions.** The first sanitiser patterns could slow badly on malformed input, and the
  `.docx` paragraph pattern could merge an empty paragraph into the next. Both were tightened on code reading.
- **Constraint, not preference:** no package installs were available, so there is no editor, sanitiser or
  `.docx` library. See ARCHITECTURE.md.

_Add your own: what you changed, questioned or rejected when reviewing._

## How correctness and UX were verified

- Automated tests (`npm test`): roles and revocation, stale saves, persistence across restart, import and
  validation errors, sanitiser cases.
- Scripted Chromium run: formatting, reload, flush on leaving, sharing as a second user, view-only mode,
  conflict handling, import, paste, and no horizontal overflow at 390 px.
- Screenshots reviewed.

**Not verified:** Firefox, Safari, real touch devices, the Docker build, a clean `npm install`, and the deployment.

_Add your own manual checks._
