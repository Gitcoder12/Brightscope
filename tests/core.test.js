import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  stripHtml,
  safeUrl,
  truncate,
  invertedIndexToText,
  fetchWithTimeout,
  fetchJsonWithTimeout,
  fetchTextWithTimeout,
} from '../api/core.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('api/core.js escaping and sanitization', () => {
  it('escapeHtml escapes &, <, >, double quotes, and single quotes', () => {
    const raw = `<a href="x" onclick='alert("xss")'>A & B</a>`;
    assert.equal(
      escapeHtml(raw),
      '&lt;a href=&quot;x&quot; onclick=&#39;alert(&quot;xss&quot;)&#39;&gt;A &amp; B&lt;/a&gt;'
    );
  });

  it('escapeHtml handles null, undefined, and numeric values safely', () => {
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
    assert.equal(escapeHtml(2026), '2026');
  });

  it('safeUrl permits http/https and rejects javascript/data/vbscript/invalid URLs', () => {
    assert.equal(safeUrl('https://doi.org/10.1000/abc'), 'https://doi.org/10.1000/abc');
    assert.equal(safeUrl('http://arxiv.org/abs/2401.00001'), 'http://arxiv.org/abs/2401.00001');
    assert.equal(safeUrl('javascript:alert(1)'), null);
    assert.equal(safeUrl('  JAVASCRIPT:alert(1)  '), null);
    assert.equal(safeUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(safeUrl('vbscript:msgbox(1)'), null);
    assert.equal(safeUrl('not a url'), null);
    assert.equal(safeUrl(''), null);
    assert.equal(safeUrl(null), null);
  });

  it('stripHtml removes tags, script blocks, and decodes entities safely', () => {
    const input = '<p>Graphene &amp; <b>Battery</b> <img src=x onerror="alert(1)"><script>evil()</script> Advances</p>';
    assert.equal(stripHtml(input), 'Graphene & Battery Advances');
  });

  it('truncate handles null/undefined and trims to requested length', () => {
    assert.equal(truncate(null, 10), '');
    assert.equal(truncate('abcdef', 3), 'abc');
  });

  it('invertedIndexToText reconstructs OpenAlex inverted abstracts cleanly', () => {
    const inv = { Graphene: [0], enables: [1], fast: [2], charging: [3], ignored: 'bad' };
    assert.equal(invertedIndexToText(inv), 'Graphene enables fast charging');
    assert.equal(invertedIndexToText(null), '');
  });
});

describe('api/core.js timeout fetch helpers', () => {
  it('fetchJsonWithTimeout returns parsed JSON on 200 OK', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), { status: 200 });
    const data = await fetchJsonWithTimeout('https://example.test/api', 2000);
    assert.deepEqual(data, { ok: true });
  });

  it('fetchJsonWithTimeout throws HTTP status error on non-2xx responses (429/500)', async () => {
    globalThis.fetch = async () => new Response('Rate limited', { status: 429 });
    await assert.rejects(
      () => fetchJsonWithTimeout('https://example.test/api', 2000),
      err => err.message.includes('HTTP 429') && err.status === 429
    );
  });

  it('fetchJsonWithTimeout throws on malformed JSON', async () => {
    globalThis.fetch = async () => new Response('not-json{', { status: 200 });
    await assert.rejects(() => fetchJsonWithTimeout('https://example.test/api', 2000));
  });

  it('fetchTextWithTimeout aborts stalled body consumption when timeout expires', async () => {
    globalThis.fetch = async (_url, { signal }) => ({
      ok: true,
      status: 200,
      text: () =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('Aborted due to timeout')));
        }),
    });

    await assert.rejects(
      () => fetchTextWithTimeout('https://example.test/slow-body', 50),
      /Aborted due to timeout/
    );
  });

  it('fetchWithTimeout aborts slow header responses when timeout expires', async () => {
    globalThis.fetch = async (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Header timeout')));
      });

    await assert.rejects(
      () => fetchWithTimeout('https://example.test/slow-headers', 50),
      /Header timeout/
    );
  });
});
