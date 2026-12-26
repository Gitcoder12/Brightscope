// PubMed NCBI E-utilities API wrapper
import { fetchJsonWithTimeout, safeUrl, stripHtml } from './core.js';

export async function searchPubMed(query, limit = 15, options = {}) {
  const cleanQuery = typeof query === 'string' ? query.trim() : '';
  if (!cleanQuery) return [];

  const timeout = options.timeout ?? 10000;
  const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(cleanQuery)}&retmode=json&retmax=${limit}`;
  const searchData = await fetchJsonWithTimeout(searchUrl, timeout, {
    headers: { Accept: 'application/json' },
    signal: options.signal,
  });

  const ids = Array.isArray(searchData?.esearchresult?.idlist)
    ? searchData.esearchresult.idlist.filter(Boolean)
    : [];
  if (!ids.length) return [];

  const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${encodeURIComponent(ids.join(','))}&retmode=json`;
  const summaryData = await fetchJsonWithTimeout(summaryUrl, timeout, {
    headers: { Accept: 'application/json' },
    signal: options.signal,
  });

  const resultMap = summaryData?.result && typeof summaryData.result === 'object' ? summaryData.result : {};
  return ids
    .map(id => resultMap[id])
    .filter(Boolean)
    .map(p => {
      const title = stripHtml(p.title || '');
      const authors = Array.isArray(p.authors)
        ? p.authors.map(a => (a?.name || '').trim()).filter(Boolean)
        : [];
      const doi = Array.isArray(p.articleids)
        ? p.articleids.find(x => x?.idtype === 'doi' && x?.value)?.value || null
        : null;
      const pubdate = typeof p.pubdate === 'string' ? p.pubdate.trim() : '';
      const parsedYear = parseInt(pubdate.slice(0, 4), 10);
      const year = Number.isFinite(parsedYear) ? parsedYear : null;
      const uid = p.uid ? String(p.uid).trim() : '';
      const resolvedUrl = uid ? safeUrl(`https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(uid)}/`) : null;

      return {
        title,
        abstract: '',
        url: resolvedUrl || '#',
        date: year ? String(year) : 'Unknown',
        year,
        doi,
        venue: p.fulljournalname || p.source || null,
        source: 'PubMed',
        type: 'paper',
        citations: 0,
        authors: authors.length ? authors.join(', ') : 'Unknown',
        authorList: authors,
        pubmedId: uid || null,
      };
    })
    .filter(r => r.title);
}
