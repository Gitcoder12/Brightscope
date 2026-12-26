// arXiv API wrapper — queries export.arxiv.org directly by default;
// optional proxy prefixes may be explicitly supplied via `options.proxies`.
import { fetchTextWithTimeout, safeUrl, stripHtml, truncate } from './core.js';

function extractTagText(block, tagName) {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(re);
  return match ? stripHtml(match[1]) : '';
}

function parseArxivEntries(xmlText) {
  if (!xmlText || typeof xmlText !== 'string') return [];

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const xml = parser.parseFromString(xmlText, 'text/xml');
    if (xml.querySelector('parsererror')) {
      throw new Error('Malformed arXiv XML response');
    }
    const entries = Array.from(xml.querySelectorAll('entry'));
    return entries
      .map(entry => {
        const title = (entry.querySelector('title')?.textContent || '').replace(/\s+/g, ' ').trim();
        const rawSummary = (entry.querySelector('summary')?.textContent || '').replace(/\s+/g, ' ').trim();
        const summary = truncate(rawSummary, 400);
        const rawLink = (entry.querySelector('id')?.textContent || '').trim();
        const url = safeUrl(rawLink);
        const pdfHref = entry.querySelector('link[title="pdf"]')?.getAttribute('href') || '';
        const pdf = safeUrl(pdfHref);
        const date = (entry.querySelector('published')?.textContent || '').trim().slice(0, 10);
        const parsedYear = parseInt(date.slice(0, 4), 10);
        const year = Number.isFinite(parsedYear) ? parsedYear : null;
        const authors = Array.from(entry.querySelectorAll('author > name'))
          .map(n => (n.textContent || '').trim())
          .filter(Boolean);
        const arxivId = rawLink.includes('/abs/') ? rawLink.split('/abs/').pop() : null;
        return {
          title,
          abstract: summary,
          summary,
          url: url || '#',
          pdf,
          date: date || 'Unknown',
          year,
          authors: authors.length ? authors.join(', ') : 'Unknown',
          authorList: authors,
          source: 'arXiv',
          type: 'paper',
          category: 'preprint',
          citations: 0,
          arxivId,
        };
      })
      .filter(r => r.title);
  }

  // Fallback Atom <entry> parser for Node.js environments without DOMParser
  if (!/<feed\b/i.test(xmlText) && !/<entry\b/i.test(xmlText)) {
    throw new Error('Malformed arXiv XML response');
  }
  const entryBlocks = xmlText.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) || [];
  return entryBlocks
    .map(block => {
      const title = extractTagText(block, 'title');
      const summary = truncate(extractTagText(block, 'summary'), 400);
      const rawLink = extractTagText(block, 'id');
      const url = safeUrl(rawLink);
      const pdfMatch = block.match(/<link\b[^>]*title=["']pdf["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i)
        || block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*title=["']pdf["'][^>]*\/?>/i);
      const pdf = safeUrl(pdfMatch ? pdfMatch[1] : '');
      const date = extractTagText(block, 'published').slice(0, 10);
      const parsedYear = parseInt(date.slice(0, 4), 10);
      const year = Number.isFinite(parsedYear) ? parsedYear : null;
      const authorMatches = [...block.matchAll(/<author\b[^>]*>[\s\S]*?<name\b[^>]*>([\s\S]*?)<\/name>[\s\S]*?<\/author>/gi)];
      const authors = authorMatches.map(m => stripHtml(m[1])).filter(Boolean);
      const arxivId = rawLink.includes('/abs/') ? rawLink.split('/abs/').pop() : null;
      return {
        title,
        abstract: summary,
        summary,
        url: url || '#',
        pdf,
        date: date || 'Unknown',
        year,
        authors: authors.length ? authors.join(', ') : 'Unknown',
        authorList: authors,
        source: 'arXiv',
        type: 'paper',
        category: 'preprint',
        citations: 0,
        arxivId,
      };
    })
    .filter(r => r.title);
}

export async function searchArxiv(query, limit = 15, options = {}) {
  const cleanQuery = typeof query === 'string' ? query.trim() : '';
  if (!cleanQuery) return [];

  const timeout = options.timeout ?? 10000;
  const arxivUrl = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(cleanQuery)}&max_results=${limit}&sortBy=submittedDate&sortOrder=descending`;

  // Always try direct first; only use proxies explicitly supplied by the caller.
  const endpoints = [
    arxivUrl,
    ...(Array.isArray(options.proxies)
      ? options.proxies.filter(p => typeof p === 'string' && p.trim()).map(p => `${p}${encodeURIComponent(arxivUrl)}`)
      : []),
  ];

  let lastError = null;
  for (const endpoint of endpoints) {
    try {
      const text = await fetchTextWithTimeout(endpoint, timeout, {
        headers: { Accept: 'application/atom+xml' },
        signal: options.signal,
      });
      return parseArxivEntries(text);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('arXiv request failed');
}
