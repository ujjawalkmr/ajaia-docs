// Allowlist HTML sanitiser, used by the server on every write/import and by the
// client on paste. It never copies a tag through: it only emits fixed strings for
// allowed tag names, drops every attribute, and escapes all other "<" and ">".

const ALLOWED = new Set(['p', 'br', 'h1', 'h2', 'h3', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'blockquote']);
const RENAME = { b: 'strong', i: 'em', strike: 's', del: 's', div: 'p', h4: 'h3', h5: 'h3', h6: 'h3' };
// Blocks that HTML does not allow inside <p>. Browsers' editing commands can
// produce <p><ul>...</ul></p>, which would reopen with stray blank lines.
const ENDS_PARAGRAPH = new Set(['p', 'h1', 'h2', 'h3', 'ul', 'ol', 'blockquote']);
// Elements whose content must be discarded along with the tag.
const DROP_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'template', 'noscript', 'title', 'textarea', 'svg', 'math']);

const TOKEN = /<!--[\s\S]*?(?:-->|$)|<![^<>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:"[^"]*"|'[^']*'|[^'"<>])*)>/g;

const escapeText = (text) =>
  text
    .replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]*|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

export function sanitizeHtml(input) {
  const html = String(input ?? '');
  const open = [];
  let out = '';
  let last = 0;
  let skipping = null;

  for (const match of html.matchAll(TOKEN)) {
    const [token, slash, rawName] = match;
    if (!skipping) out += escapeText(html.slice(last, match.index));
    last = match.index + token.length;
    if (!rawName) continue; // comment or doctype

    const lower = rawName.toLowerCase();
    if (skipping) {
      if (slash && lower === skipping) skipping = null;
      continue;
    }
    if (DROP_CONTENT.has(lower)) {
      if (!slash && !token.endsWith('/>')) skipping = lower;
      continue;
    }
    const name = RENAME[lower] ?? lower;
    if (!ALLOWED.has(name)) continue; // unknown tag: drop it, keep its text
    if (name === 'br') {
      out += '<br>';
    } else if (!slash) {
      const paragraph = ENDS_PARAGRAPH.has(name) ? open.lastIndexOf('p') : -1;
      if (paragraph !== -1) {
        while (open.length > paragraph) {
          const closing = open.pop();
          // Drop a wrapper that never received content instead of leaving <p></p>.
          if (out.endsWith(`<${closing}>`)) out = out.slice(0, -(closing.length + 2));
          else out += `</${closing}>`;
        }
      }
      open.push(name);
      out += `<${name}>`;
    } else {
      const at = open.lastIndexOf(name);
      if (at === -1) continue; // stray closing tag
      while (open.length > at) out += `</${open.pop()}>`;
    }
  }
  if (!skipping) out += escapeText(html.slice(last));
  while (open.length) out += `</${open.pop()}>`;
  return out;
}
