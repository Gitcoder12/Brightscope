// patents-view.js — API wrapper for US patents (PatentsView)
// Documentation: https://patentsview.org/apis
import { fetchJsonWithTimeout, safeUrl, truncate } from '../../api/core.js';

export async function searchPatents(query, limit = 10, options = {}) {
  const cleanQuery = escapePatentsViewQuery(query);
  if (!cleanQuery) return [];

  const timeout = options.timeout ?? 10000;
  // Build PatentsView API request (search in patent title)
  const payload = {
    q: { _text_any: { patent_title: cleanQuery } },
    f: ['patent_id', 'patent_title', 'patent_abstract', 'patent_date', 'assignee_organization', 'inventor_name_first', 'inventor_name_last'],
    o: { per_page: limit, matched_subentities_only: true },
  };

  const url = 'https://api.patentsview.org/patents/query';

  const data = await fetchJsonWithTimeout(url, timeout, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: options.signal,
  });

  const patents = Array.isArray(data?.patents) ? data.patents : [];

  return patents.map(patent => {
    const assignee = patent?.assignees?.[0]?.assignee_organization || 'Unknown Assignee';
    const inventors = Array.isArray(patent?.inventors)
      ? patent.inventors
          .map(i => `${i?.inventor_name_first || ''} ${i?.inventor_name_last || ''}`.trim())
          .filter(Boolean)
          .join(', ') || 'Unknown'
      : 'Unknown';
    const rawDate = typeof patent?.patent_date === 'string' ? patent.patent_date.trim() : '';
    const parsedYear = parseInt(rawDate.slice(0, 4), 10);
    const year = Number.isFinite(parsedYear) ? parsedYear : null;
    const title = String(patent?.patent_title || 'Untitled Patent').replace(/\s+/g, ' ').trim();
    const abstract = truncate(patent?.patent_abstract || 'No abstract available.', 400);
    const patentNumber = typeof patent?.patent_id === 'string' ? patent.patent_id.trim() : '';
    const urlLink = patentNumber
      ? safeUrl(`https://patents.google.com/patent/US${encodeURIComponent(patentNumber.replace(/^US/i, ''))}`) || '#'
      : '#';

    return {
      title,
      abstract,
      url: urlLink,
      date: rawDate ? rawDate.slice(0, 10) : 'Unknown',
      year,
      source: `Patent · ${assignee}`,
      type: 'patent',
      inventors,
      number: patentNumber,
      citations: 0, // PatentsView simple query does not include citation counts
    };
  });
}

// Helper: sanitize query text for PatentsView _text_any syntax
export function escapePatentsViewQuery(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim();
}
