import { fetchJsonWithTimeout, safeUrl, stripHtml, truncate } from './core.js';

export async function searchCrossref(query, limit = 15, options = {}) {
  const cleanQuery = typeof query === 'string' ? query.trim() : '';
  if (!cleanQuery) return [];

  const timeout = options.timeout ?? 10000;
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(cleanQuery)}&rows=${limit}&sort=relevance`;
  const data = await fetchJsonWithTimeout(url, timeout, {
    headers: { Accept: 'application/json' },
    signal: options.signal,
  });
  const items = Array.isArray(data?.message?.items) ? data.message.items : [];

  return items
    .filter(item => item && Array.isArray(item.title) && item.title[0] && item.type !== 'dataset')
    .map(item => {
      const rawYear = item.issued?.['date-parts']?.[0]?.[0];
      const parsedYear = Number.isInteger(rawYear) ? rawYear : parseInt(rawYear, 10);
      const year = Number.isFinite(parsedYear) ? parsedYear : null;
      const doi = typeof item.DOI === 'string' && item.DOI.trim() ? item.DOI.trim() : null;
      const resolvedUrl = safeUrl(item.URL) || (doi ? safeUrl(`https://doi.org/${doi}`) : null);
      const authors = Array.isArray(item.author)
        ? item.author.map(a => `${a?.given || ''} ${a?.family || ''}`.trim()).filter(Boolean)
        : [];
      return {
        title: String(item.title[0]).replace(/\s+/g, ' ').trim(),
        abstract: truncate(stripHtml(item.abstract || ''), 400),
        url: resolvedUrl || '#',
        date: year ? String(year) : 'Unknown',
        year,
        doi,
        venue: Array.isArray(item['container-title']) ? item['container-title'][0] || null : null,
        source: 'Crossref',
        type: 'paper',
        citations: Number.isFinite(item['is-referenced-by-count']) ? item['is-referenced-by-count'] : 0,
        authors: authors.length ? authors.join(', ') : 'Unknown',
        authorList: authors,
      };
    })
    .filter(r => r.title);
}
