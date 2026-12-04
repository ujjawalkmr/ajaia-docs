import { marked } from 'marked';
import { sanitizeHtml } from '../shared/sanitize.js';
import { docxToHtml } from './docx.js';
import { HttpError } from './errors.js';

export const SUPPORTED_EXTENSIONS = ['.txt', '.md', '.docx'];
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

const escapeAll = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function decodeText(buffer) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new HttpError(400, 'File is not valid UTF-8 text');
  }
  if (text.includes('\u0000')) throw new HttpError(400, 'File looks binary, not text');
  return text.replace(/\r\n?/g, '\n');
}

const textToHtml = (text) =>
  text
    .split(/\n{2,}/)
    .filter((block) => block.trim())
    .map((block) => `<p>${escapeAll(block).replace(/\n/g, '<br>')}</p>`)
    .join('');

export function importFile(filename, buffer) {
  const dot = filename.lastIndexOf('.');
  const extension = dot === -1 ? '' : filename.slice(dot).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    throw new HttpError(415, `Unsupported file type. Use ${SUPPORTED_EXTENSIONS.join(', ')}`);
  }
  if (buffer.length === 0) throw new HttpError(400, 'File is empty');

  let html;
  if (extension === '.docx') {
    try {
      html = docxToHtml(buffer);
    } catch {
      throw new HttpError(400, 'Could not read this .docx file');
    }
  } else if (extension === '.md') {
    html = marked.parse(decodeText(buffer), { async: false });
  } else {
    html = textToHtml(decodeText(buffer));
  }

  const title = filename.slice(0, dot).trim().slice(0, 120) || 'Imported document';
  // Newlines between block tags are formatting noise from the Markdown renderer.
  return { title, content: sanitizeHtml(html).replace(/>\n+(?=<|$)/g, '>') };
}
