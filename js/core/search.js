import { searchCrossref } from '../../api/crossref.js';
import { searchOpenAlex } from '../../api/openalex.js';
import { searchArxiv } from '../../api/arxiv.js';
import { searchPatents } from '../../api/patents.js';
import { searchPubMed } from '../../api/pubmed.js';
import { searchDOAJ } from '../../api/doaj.js';

export const DEFAULT_PROVIDERS = Object.freeze({
  crossref: searchCrossref,
  openalex: searchOpenAlex,
  arxiv: searchArxiv,
  patents: searchPatents,
  pubmed: searchPubMed,
  doaj: searchDOAJ,
});

export const DEFAULT_SOURCES = Object.freeze(Object.keys(DEFAULT_PROVIDERS));

/**
 * Query selected providers in parallel and preserve per-source provenance,
 * timing, and partial-failure status so callers can distinguish an empty
 * provider from a failed/rate-limited/timed-out provider.
 */
export async function aggregateWithStatus(query, sources = DEFAULT_SOURCES, options = {}) {
  const cleanQuery = typeof query === 'string' ? query.trim() : '';
  const providerMap = { ...DEFAULT_PROVIDERS, ...(options.providers || {}) };
  const requested = Array.isArray(sources) ? sources : DEFAULT_SOURCES;

  if (!cleanQuery) {
    return {
      query: '',
      results: [],
      sources: requested.map(id => ({
        id,
        status: 'empty',
        count: 0,
        durationMs: 0,
        error: null,
      })),
    };
  }

  const limit = options.limit;
  const tasks = requested.map(async id => {
    const started = Date.now();
    const fn = providerMap[id];
    if (typeof fn !== 'function') {
      return {
        id,
        status: 'error',
        count: 0,
        durationMs: Date.now() - started,
        error: `Unknown provider: ${id}`,
        items: [],
      };
    }

    try {
      const items = await fn(cleanQuery, limit, options);
      const list = Array.isArray(items) ? items : [];
      return {
        id,
        status: list.length > 0 ? 'ok' : 'empty',
        count: list.length,
        durationMs: Date.now() - started,
        error: null,
        items: list,
      };
    } catch (err) {
      return {
        id,
        status: 'error',
        count: 0,
        durationMs: Date.now() - started,
        error: err?.message || String(err),
        items: [],
      };
    }
  });

  const settled = await Promise.all(tasks);
  return {
    query: cleanQuery,
    results: settled.flatMap(entry => entry.items),
    sources: settled.map(({ items: _items, ...meta }) => meta),
  };
}

/**
 * Backward-compatible flat aggregator.
 */
export async function aggregateAll(query, sources = DEFAULT_SOURCES, options = {}) {
  const { results } = await aggregateWithStatus(query, sources, options);
  return results;
}
