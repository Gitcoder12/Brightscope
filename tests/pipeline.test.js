import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { aggregateAll, aggregateWithStatus } from '../js/core/search.js';
import { dedupeByTitle, normalizeTitle, normalizeDoi } from '../js/core/dedupe.js';
import { sortByDate, sortByCitations, filterBySource, filterByYear, filterByType } from '../js/core/sort-filter.js';

describe('js/core/search.js aggregation and partial failure visibility', () => {
  it('aggregateWithStatus reports per-provider ok, empty, and error statuses', async () => {
    const mockProviders = {
      openalex: async () => [{ title: 'Paper A', source: 'OpenAlex', date: '2025' }],
      crossref: async () => [],
      arxiv: async () => {
        throw new Error('HTTP 429');
      },
    };

    const report = await aggregateWithStatus('graphene', ['openalex', 'crossref', 'arxiv', 'unknown_src'], {
      providers: mockProviders,
    });

    assert.equal(report.query, 'graphene');
    assert.equal(report.results.length, 1);
    assert.equal(report.sources.length, 4);

    const byId = Object.fromEntries(report.sources.map(s => [s.id, s]));
    assert.equal(byId.openalex.status, 'ok');
    assert.equal(byId.openalex.count, 1);
    assert.equal(byId.crossref.status, 'empty');
    assert.equal(byId.crossref.count, 0);
    assert.equal(byId.arxiv.status, 'error');
    assert.match(byId.arxiv.error, /429/);
    assert.equal(byId.unknown_src.status, 'error');
    assert.match(byId.unknown_src.error, /Unknown provider/);
  });

  it('aggregateAll returns flat list and handles empty queries without calling providers', async () => {
    let called = false;
    const items = await aggregateAll('   ', ['openalex'], {
      providers: {
        openalex: async () => {
          called = true;
          return [];
        },
      },
    });
    assert.deepEqual(items, []);
    assert.equal(called, false);
  });
});

describe('js/core/dedupe.js normalization and metadata enrichment', () => {
  it('normalizes titles and DOIs consistently', () => {
    assert.equal(normalizeTitle('  Graphene: A Review!  '), 'graphene a review');
    assert.equal(normalizeDoi('https://dx.doi.org/10.1000/XYZ '), '10.1000/xyz');
  });

  it('deduplicates across punctuation/case and DOI while enriching missing fields', () => {
    const deduped = dedupeByTitle([
      null,
      { title: '' },
      {
        title: 'Graphene Batteries.',
        source: 'arXiv',
        url: 'https://arxiv.org/abs/2401.00001',
        pdf: 'https://arxiv.org/pdf/2401.00001',
        citations: 0,
        abstract: '',
      },
      {
        title: '  graphene   batteries ',
        source: 'OpenAlex',
        doi: '10.1000/gb.1',
        citations: 120,
        abstract: 'High capacity storage.',
        year: 2024,
      },
      {
        title: 'Completely Different Title Variant',
        source: 'Crossref',
        doi: 'https://doi.org/10.1000/gb.1',
        venue: 'Nature Energy',
      },
    ]);

    assert.equal(deduped.length, 1);
    assert.equal(deduped[0].citations, 120);
    assert.equal(deduped[0].abstract, 'High capacity storage.');
    assert.equal(deduped[0].pdf, 'https://arxiv.org/pdf/2401.00001');
    assert.equal(deduped[0].venue, 'Nature Energy');
    assert.deepEqual(deduped[0].sources, ['arXiv', 'OpenAlex', 'Crossref']);
  });
});

describe('js/core/sort-filter.js sorting and filtering', () => {
  it('sortByDate handles mixed numeric years, ISO strings, and Unknown dates without crashing', () => {
    const items = [
      { title: 'Old', date: 2019 },
      { title: 'Unknown', date: 'Unknown' },
      { title: 'Missing' },
      { title: 'Newest', date: '2025-04-01' },
      { title: 'Mid', date: '2022' },
    ];

    const desc = sortByDate(items, true);
    assert.deepEqual(
      desc.map(i => i.title),
      ['Newest', 'Mid', 'Old', 'Unknown', 'Missing']
    );

    const asc = sortByDate(items, false);
    assert.deepEqual(
      asc.map(i => i.title),
      ['Old', 'Mid', 'Newest', 'Unknown', 'Missing']
    );
  });

  it('sortByCitations and filter helpers work on both citations and citedBy fields', () => {
    const items = [
      { title: 'A', citations: 5, source: 'OpenAlex', sources: ['OpenAlex', 'arXiv'], year: 2024, type: 'paper' },
      { title: 'B', citedBy: 50, source: 'Crossref', year: 2022, type: 'paper' },
      { title: 'C', citations: 0, source: 'Google Patents', type: 'patent' },
    ];

    assert.equal(sortByCitations(items)[0].title, 'B');
    assert.equal(filterBySource(items, 'arXiv').length, 1);
    assert.equal(filterByYear(items, 2022).length, 1);
    assert.equal(filterByType(items, 'patent').length, 1);
  });
});
