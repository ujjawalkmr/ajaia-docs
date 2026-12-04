import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { importFile } from '../server/importers.js';
import { sanitizeHtml } from '../shared/sanitize.js';

test('sanitiser removes scripts, handlers and unknown tags', () => {
  assert.equal(sanitizeHtml('<p onclick="x()">hi<script>alert(1)</script></p>'), '<p>hi</p>');
  assert.equal(sanitizeHtml('<img src=x onerror=alert(1)>ok'), 'ok');
  assert.equal(sanitizeHtml('<a href="javascript:alert(1)">link</a>'), 'link');
  assert.equal(sanitizeHtml('<p title="a>b">t</p>'), '<p>t</p>');
  assert.doesNotMatch(sanitizeHtml('<<script>script>alert(1)'), /<script/i);
  assert.equal(sanitizeHtml('<img src=x onerror=alert(1)'), '&lt;img src=x onerror=alert(1)');
});

test('sanitiser normalises browser markup and balances tags', () => {
  assert.equal(sanitizeHtml('<div><b>a</b> <i>b</i></div>'), '<p><strong>a</strong> <em>b</em></p>');
  assert.equal(sanitizeHtml('<p><strong>open'), '<p><strong>open</strong></p>');
  assert.equal(sanitizeHtml('a &amp; b & c &nbsp;'), 'a &amp; b &amp; c &nbsp;');
});

test('lists wrapped in a paragraph by the browser are unwrapped', () => {
  assert.equal(sanitizeHtml('<p><ul><li>a</li></ul></p><p><br></p>'), '<ul><li>a</li></ul><p><br></p>');
  assert.equal(sanitizeHtml('<p>intro<ol><li>b</li></ol></p>'), '<p>intro</p><ol><li>b</li></ol>');
});

test('txt import escapes markup and keeps paragraphs', () => {
  const { content } = importFile('x.txt', Buffer.from('<b>literal</b>\nline two\r\n\r\nnext'));
  assert.equal(content, '<p>&lt;b&gt;literal&lt;/b&gt;<br>line two</p><p>next</p>');
});

test('docx import keeps headings, inline styles and both list types', () => {
  const { content } = importFile('sample.docx', readFileSync(new URL('./fixtures/sample.docx', import.meta.url)));
  assert.equal(
    content,
    '<h1>Project brief</h1><p><strong>Bold</strong>, <em>italic</em> and <u>underlined</u> &amp; plain.</p>' +
      '<ul><li>First bullet</li><li>Second bullet</li></ul><ol><li>Step one</li><li>Step two</li></ol>',
  );
});
