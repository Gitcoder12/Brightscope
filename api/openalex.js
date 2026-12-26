import { fetchJsonWithTimeout, invertedIndexToText, safeUrl, truncate } from './core.js';

export async function searchOpenAlex(query, limit = 20, options = {}) {
  const cleanQuery = typeof query === 'string' ? query.trim() : '';
  if (!cleanQuery) return [];

  const timeout = options.timeout ?? 10000;
  const mailtoParam = options.mailto ? `&mailto=${encodeURIComponent(options.mailto)}` : '';
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(cleanQuery)}&per_page=${limit}${mailtoParam}`;

  const data = await fetchJsonWithTimeout(url, timeout, {
    headers: { Accept: 'application/json' },
    signal: options.signal,
  });
  const results = Array.isArray(data?.results) ? data.results : [];

  return results
    .map(item => {
      const title = String(item?.display_name || item?.title || '').replace(/\s+/g, ' ').trim();
      const rawDoi = typeof item?.doi === 'string' ? item.doi.trim() : '';
      const doi = rawDoi ? rawDoi.replace(/^https?:\/\/doi\.org\//i, '') : null;
      const resolvedUrl = safeUrl(rawDoi) || safeUrl(item?.id) || (doi ? safeUrl(`https://doi.org/${doi}`) : null);
      const parsedYear = parseInt(item?.publication_year, 10);
      const year = Number.isFinite(parsedYear) ? parsedYear : null;
      const pubDate = typeof item?.publication_date === 'string' && item.publication_date.trim()
        ? item.publication_date.trim().slice(0, 10)
        : (year ? String(year) : 'Unknown');
      const authors = Array.isArray(item?.authorships)
        ? item.authorships.map(a => a?.author?.display_name?.trim()).filter(Boolean)
        : [];
      const abstract = truncate(invertedIndexToText(item?.abstract_inverted_index), 400);

      return {
        title,
        abstract,
        url: resolvedUrl || '#',
        link: resolvedUrl || '#',
        date: pubDate,
        year,
        doi,
        venue: item?.primary_location?.source?.display_name || null,
        citations: Number.isFinite(item?.cited_by_count) ? item.cited_by_count : 0,
        authors: authors.length ? authors.join(', ') : 'Unknown',
        authorList: authors,
        source: 'OpenAlex',
        type: 'paper',
      };
    })
    .filter(r => r.title);
}
