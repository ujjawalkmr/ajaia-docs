// Minimal .docx -> HTML converter. A .docx is a zip of XML files; we read
// word/document.xml (plus numbering.xml to tell bullets from numbers).
// Supported: paragraphs, headings, bold, italic, underline, flat lists.
// Not supported: tables as tables (their text is kept), images, nesting, links.
import { inflateRawSync } from 'node:zlib';

const MAX_XML_BYTES = 8 * 1024 * 1024; // guards against zip bombs

export function readZipEntry(buffer, wanted) {
  // Locate the "end of central directory" record, scanning back from the end.
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end === -1) throw new Error('Not a zip file');
  const count = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);

  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error('Corrupt zip');
    const method = buffer.readUInt16LE(offset + 10);
    const size = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const local = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    if (name === wanted) {
      const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
      const data = buffer.subarray(start, start + size);
      if (method === 0) return data.toString('utf8');
      if (method === 8) return inflateRawSync(data, { maxOutputLength: MAX_XML_BYTES }).toString('utf8');
      throw new Error('Unsupported zip compression');
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

const attr = (xml, element) => xml.match(new RegExp(`<w:${element}\\b[^>]*\\bw:val="([^"]*)"`))?.[1];

// A toggle such as <w:b/> is on unless it carries val="0" / "false" / "none".
const isOn = (props, element) => {
  const found = props.match(new RegExp(`<w:${element}(?=[\\s/>])[^>]*>`));
  return !!found && !/w:val="(0|false|none)"/.test(found[0]);
};

function listTypes(numberingXml) {
  const formats = {};
  for (const [, id, body] of numberingXml.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    formats[id] = attr(body, 'numFmt') === 'bullet' ? 'ul' : 'ol';
  }
  const types = {};
  for (const [, numId, body] of numberingXml.matchAll(/<w:num\b[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g)) {
    types[numId] = formats[attr(body, 'abstractNumId')] ?? 'ul';
  }
  return types;
}

function runsToHtml(paragraph) {
  let html = '';
  for (const [, run] of paragraph.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)) {
    const props = run.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/)?.[1] ?? '';
    let text = '';
    // XML text is already entity-escaped, so it is safe to place in HTML as is.
    for (const part of run.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(br|tab|cr)\b[^>]*\/>/g)) {
      text += part[1] ?? (part[2] === 'tab' ? ' ' : '<br>');
    }
    if (!text) continue;
    if (isOn(props, 'u')) text = `<u>${text}</u>`;
    if (isOn(props, 'i')) text = `<em>${text}</em>`;
    if (isOn(props, 'b')) text = `<strong>${text}</strong>`;
    html += text;
  }
  return html;
}

export function docxToHtml(buffer) {
  const xml = readZipEntry(buffer, 'word/document.xml');
  if (!xml) throw new Error('Missing word/document.xml');
  const lists = listTypes(readZipEntry(buffer, 'word/numbering.xml') ?? '');
  let html = '';
  let openList = null;
  const closeList = () => {
    if (openList) html += `</${openList}>`;
    openList = null;
  };

  for (const [, body = ''] of xml.matchAll(/<w:p(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/w:p>)/g)) {
    const props = body.match(/<w:pPr>([\s\S]*?)<\/w:pPr>/)?.[1] ?? '';
    const style = attr(props, 'pStyle') ?? '';
    const text = runsToHtml(body);
    const numId = attr(props, 'numId');
    const list = numId && numId !== '0' ? (lists[numId] ?? 'ul')
      : /^ListBullet/i.test(style) ? 'ul'
      : /^ListNumber/i.test(style) ? 'ol'
      : null;

    if (list) {
      if (openList !== list) {
        closeList();
        html += `<${list}>`;
        openList = list;
      }
      html += `<li>${text}</li>`;
      continue;
    }
    closeList();
    const heading = style.match(/^Heading([1-9])$/i);
    const tag = style === 'Title' ? 'h1' : heading ? `h${Math.min(Number(heading[1]), 3)}` : 'p';
    html += `<${tag}>${text || '<br>'}</${tag}>`;
  }
  closeList();
  return html;
}
