import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { searchArxiv } from '../api/arxiv.js';
import { searchCrossref } from '../api/crossref.js';
import { searchDOAJ } from '../api/doaj.js';
import { searchOpenAlex } from '../api/openalex.js';
import { searchPatents } from '../api/patents.js';
import { searchPubMed } from '../api/pubmed.js';
import { searchPatents as searchPatentsView, escapePatentsViewQuery } from '../js/patents/patents-view.js';
import { buildProxiedUrl, createProxiedFetch } from '../cors-bypass.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('API adapters (fixture-based deterministic tests)', () => {
  it('searchOpenAlex reconstructs inverted abstracts, normalizes URL/DOI, and handles empty query', async () => {
    assert.deepEqual(await searchOpenAlex('   '), []);

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              id: 'https://openalex.org/W123',
              display_name: 'Graphene   Battery\nElectrodes',
              doi: 'https://doi.org/10.1000/graphene.1',
              publication_year: 2024,
              publication_date: '2024-05-12',
              cited_by_count: 42,
              authorships: [{ author: { display_name: 'Alice Chen' } }, { author: { display_name: 'Bob Patel' } }],
              primary_location: { source: { display_name: 'Energy Journal' } },
              abstract_inverted_index: { High: [0], density: [1], cells: [2] },
            },
          ],
        }),
        { status: 200 }
      );

    const rows = await searchOpenAlex('graphene');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].title, 'Graphene Battery Electrodes');
    assert.equal(rows[0].abstract, 'High density cells');
    assert.equal(rows[0].doi, '10.1000/graphene.1');
    assert.equal(rows[0].url, 'https://doi.org/10.1000/graphene.1');
    assert.equal(rows[0].link, 'https://doi.org/10.1000/graphene.1');
    assert.equal(rows[0].year, 2024);
    assert.equal(rows[0].citations, 42);
    assert.equal(rows[0].authors, 'Alice Chen, Bob Patel');
  });

  it('searchCrossref strips malicious HTML, validates URLs, and normalizes date as string', async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          message: {
            items: [
              {
                title: ['Quantum Error Correction'],
                author: [{ given: 'Ada', family: 'Lovelace' }],
                issued: { 'date-parts': [[2025]] },
                abstract: '<jats:p>Fault tolerant <img src=x onerror=alert(1)> qubits</jats:p>',
                DOI: '10.1000/qec',
                URL: 'javascript:alert(1)',
                'container-title': ['Quantum Review'],
                'is-referenced-by-count': 17,
              },
              {
                title: ['Ignored Dataset'],
                type: 'dataset',
              },
            ],
          },
        }),
        { status: 200 }
      );

    const rows = await searchCrossref('quantum');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].date, '2025');
    assert.equal(typeof rows[0].date, 'string');
    assert.equal(rows[0].year, 2025);
    assert.equal(rows[0].url, 'https://doi.org/10.1000/qec');
    assert.equal(rows[0].abstract, 'Fault tolerant qubits');
    assert.equal(rows[0].citations, 17);
  });

  it('searchDOAJ reads bibjson.link[].url (not broken bibjson.url) and falls back to DOI', async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              bibjson: {
                title: 'Open Access Solar Cells',
                year: '2023',
                abstract: '<p>Perovskite tandem efficiency</p>',
                link: [{ type: 'fulltext', url: 'https://journal.example/solar-cells' }],
                author: [{ name: 'Nadia Roy' }],
                journal: { title: 'Open Energy' },
              },
            },
            {
              bibjson: {
                title: 'DOI Fallback Article',
                year: 2022,
                identifier: [{ type: 'doi', id: '10.1000/doaj-fallback' }],
              },
            },
          ],
        }),
        { status: 200 }
      );

    const rows = await searchDOAJ('solar');
    assert.equal(rows.length, 2);
    assert.equal(rows[0].url, 'https://journal.example/solar-cells');
    assert.equal(rows[0].date, '2023');
    assert.equal(rows[1].url, 'https://doi.org/10.1000/doaj-fallback');
    assert.equal(rows[1].date, '2022');
  });

  it('searchPubMed queries esearch and esummary and normalizes PubMed papers', async () => {
    assert.deepEqual(await searchPubMed(''), []);

    const calls = [];
    globalThis.fetch = async url => {
      calls.push(url);
      if (url.includes('esearch.fcgi')) {
        return new Response(JSON.stringify({ esearchresult: { idlist: ['39000001'] } }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          result: {
            '39000001': {
              uid: '39000001',
              title: 'CRISPR <i>in vivo</i> editing.',
              authors: [{ name: 'Doudna J' }],
              pubdate: '2025 Mar',
              fulljournalname: 'Nature Genetics',
              articleids: [{ idtype: 'doi', value: '10.1038/ng.test' }],
            },
          },
        }),
        { status: 200 }
      );
    };

    const rows = await searchPubMed('CRISPR');
    assert.equal(calls.length, 2);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].title, 'CRISPR in vivo editing.');
    assert.equal(rows[0].url, 'https://pubmed.ncbi.nlm.nih.gov/39000001/');
    assert.equal(rows[0].doi, '10.1038/ng.test');
    assert.equal(rows[0].year, 2025);
    assert.equal(rows[0].source, 'PubMed');
  });

  it('searchArxiv queries export.arxiv.org directly without silent third-party proxies and parses Atom XML', async () => {
    const requestedUrls = [];
    const sampleAtom = `<?xml version="1.0" encoding="UTF-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <id>http://arxiv.org/abs/2501.01234v1</id>
          <published>2025-01-15T12:00:00Z</published>
          <title>  Attention Is Still   Useful </title>
          <summary>  Compact transformer  architecture. </summary>
          <author><name>Jane Doe</name></author>
          <link title="pdf" href="https://arxiv.org/pdf/2501.01234v1" rel="related" type="application/pdf"/>
        </entry>
      </feed>`;

    globalThis.fetch = async url => {
      requestedUrls.push(url);
      return new Response(sampleAtom, { status: 200 });
    };

    const rows = await searchArxiv('transformer');
    assert.equal(requestedUrls.length, 1);
    assert.ok(requestedUrls[0].startsWith('https://export.arxiv.org/api/query'));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].title, 'Attention Is Still Useful');
    assert.equal(rows[0].abstract, 'Compact transformer architecture.');
    assert.equal(rows[0].authors, 'Jane Doe');
    assert.equal(rows[0].pdf, 'https://arxiv.org/pdf/2501.01234v1');
    assert.equal(rows[0].arxivId, '2501.01234v1');
    assert.equal(rows[0].year, 2025);
  });

  it('searchArxiv throws on malformed XML instead of silently succeeding', async () => {
    globalThis.fetch = async () => new Response('<html>not an atom feed</html>', { status: 200 });
    await assert.rejects(() => searchArxiv('transformer'), /Malformed arXiv XML/);
  });

  it('searchPatents and patents-view send valid JSON query object and guard empty queries', async () => {
    assert.deepEqual(await searchPatents(null), []);
    assert.deepEqual(await searchPatentsView('   '), []);
    assert.equal(escapePatentsViewQuery('solid-state! battery?'), 'solid-state battery');

    let capturedBody = null;
    globalThis.fetch = async (_url, opts) => {
      capturedBody = JSON.parse(opts.body);
      return new Response(
        JSON.stringify({
          patents: [
            {
              patent_id: '11234567',
              patent_title: 'Solid-State Lithium Electrode',
              patent_abstract: 'High ionic conductivity separator.',
              patent_date: '2024-08-01',
              assignees: [{ assignee_organization: 'Example Energy Labs' }],
              inventors: [{ inventor_name_first: 'Sam', inventor_name_last: 'Lee' }],
            },
          ],
        }),
        { status: 200 }
      );
    };

    const p1 = await searchPatents('solid-state battery');
    assert.deepEqual(capturedBody.q, { _text_any: { patent_title: 'solid-state battery' } });
    assert.equal(p1[0].url, 'https://patents.google.com/patent/US11234567');
    assert.equal(p1[0].year, 2024);

    const p2 = await searchPatentsView('solid-state battery');
    assert.equal(p2[0].inventors, 'Sam Lee');
    assert.equal(p2[0].url, 'https://patents.google.com/patent/US11234567');
  });

  it('cors-bypass.js provides explicit opt-in helpers without mutating global fetch', async () => {
    assert.equal(globalThis.fetch, originalFetch);
    assert.equal(buildProxiedUrl('/local/path', 'https://proxy.test/?url='), '/local/path');
    assert.equal(buildProxiedUrl('http://localhost:8000/api', 'https://proxy.test/?url='), 'http://localhost:8000/api');
    assert.equal(
      buildProxiedUrl('https://export.arxiv.org/api/query?q=test', 'https://proxy.test/?url='),
      'https://proxy.test/?url=https%3A%2F%2Fexport.arxiv.org%2Fapi%2Fquery%3Fq%3Dtest'
    );
    assert.equal(
      buildProxiedUrl(new URL('https://example.org/data'), 'https://proxy.test/raw/'),
      'https://proxy.test/raw/https://example.org/data'
    );

    let seenUrl = '';
    const wrapped = createProxiedFetch('https://proxy.test/?url=', async u => {
      seenUrl = typeof u === 'string' ? u : u.url;
      return new Response('ok', { status: 200 });
    });
    await wrapped(new Request('https://example.org/test'));
    assert.equal(seenUrl, 'https://proxy.test/?url=https%3A%2F%2Fexample.org%2Ftest');
  });
});
