import { fetchJsonWithTimeout, safeUrl, truncate } from './core.js';

export async function searchPatents(query, limit = 10, options = {}) {
  const cleanQuery = typeof query === 'string' ? query.replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim() : '';
  if (!cleanQuery) return [];

  const timeout = options.timeout ?? 10000;
  const payload = {
    q: { _text_any: { patent_title: cleanQuery } },
    f: ['patent_id', 'patent_title', 'patent_abstract', 'patent_date', 'assignee_organization'],
    o: { per_page: limit, matched_subentities_only: true },
  };

  const data = await fetchJsonWithTimeout('https://api.patentsview.org/patents/query', timeout, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: options.signal,
  });

  const patents = Array.isArray(data?.patents) ? data.patents : [];
  return patents
    .map(p => {
      const assignee = p?.assignees?.[0]?.assignee_organization || 'Unknown Assignee';
      const patentNumber = typeof p?.patent_id === 'string' ? p.patent_id.trim() : '';
      const rawDate = typeof p?.patent_date === 'string' ? p.patent_date.trim() : '';
      const parsedYear = parseInt(rawDate.slice(0, 4), 10);
      const year = Number.isFinite(parsedYear) ? parsedYear : null;
      const resolvedUrl = patentNumber ? safeUrl(`https://patents.google.com/patent/US${encodeURIComponent(patentNumber.replace(/^US/i, ''))}`) : null;
      return {
        title: String(p?.patent_title || 'Untitled Patent').replace(/\s+/g, ' ').trim(),
        abstract: truncate(p?.patent_abstract || 'No abstract.', 400),
        url: resolvedUrl || '#',
        date: rawDate ? rawDate.slice(0, 10) : 'Unknown',
        year,
        source: `Patent · ${assignee}`,
        type: 'patent',
        citations: 0,
        authors: assignee,
        authorList: [assignee],
        number: patentNumber || null,
      };
    })
    .filter(r => r.title);
}
