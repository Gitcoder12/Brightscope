import { fetchJsonWithTimeout, safeUrl, stripHtml, truncate } from './core.js';

export async function searchDOAJ(query, limit = 10, options = {}) {
  const cleanQuery = typeof query === 'string' ? query.trim() : '';
  if (!cleanQuery) return [];

  const timeout = options.timeout ?? 10000;
  const url = `https://doaj.org/api/search/articles/${encodeURIComponent(cleanQuery)}?pageSize=${limit}`;
  const data = await fetchJsonWithTimeout(url, timeout, {
    headers: { Accept: 'application/json' },
    signal: options.signal,
  });
  const results = Array.isArray(data?.results) ? data.results : [];

  return results
    .map(r => {
      const b = r?.bibjson || {};
      const title = typeof b.title === 'string' ? b.title.replace(/\s+/g, ' ').trim() : '';
      const doi = Array.isArray(b.identifier)
        ? b.identifier.find(i => i?.type === 'doi' && i?.id)?.id || null
        : null;
      // DOAJ stores article links under bibjson.link[].url (not bibjson.url)
      const firstLink = Array.isArray(b.link) ? b.link.find(l => l?.url)?.url : null;
      const legacyUrl = Array.isArray(b.url) ? b.url[0] : null;
      const resolvedUrl = safeUrl(firstLink) || safeUrl(legacyUrl) || (doi ? safeUrl(`https://doi.org/${doi}`) : null);
      const parsedYear = parseInt(b.year, 10);
      const year = Number.isFinite(parsedYear) ? parsedYear : null;
      const authors = Array.isArray(b.author)
        ? b.author.map(a => (a?.name || '').trim()).filter(Boolean)
        : [];
      return {
        title,
        abstract: truncate(stripHtml(b.abstract || ''), 400),
        url: resolvedUrl || '#',
        date: year ? String(year) : 'Unknown',
        year,
        doi,
        venue: b.journal?.title || null,
        source: 'DOAJ',
        type: 'paper',
        citations: 0,
        authors: authors.length ? authors.join(', ') : 'Unknown',
        authorList: authors,
      };
    })
    .filter(r => r.title);
}
