export function normalizeTitle(title) {
  if (typeof title !== 'string') return '';
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function normalizeDoi(doi) {
  if (typeof doi !== 'string') return '';
  return doi
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .toLowerCase();
}

function mergeRecord(existing, incoming) {
  const merged = { ...existing };

  // Track multi-source provenance
  const sources = new Set(
    Array.isArray(existing.sources)
      ? existing.sources
      : (existing.source ? [existing.source] : [])
  );
  if (incoming.source) sources.add(incoming.source);
  if (Array.isArray(incoming.sources)) {
    for (const s of incoming.sources) if (s) sources.add(s);
  }
  merged.sources = Array.from(sources);

  // Preserve higher citation count
  const existingCit = Number.isFinite(existing.citations) ? existing.citations : (Number.isFinite(existing.citedBy) ? existing.citedBy : 0);
  const incomingCit = Number.isFinite(incoming.citations) ? incoming.citations : (Number.isFinite(incoming.citedBy) ? incoming.citedBy : 0);
  if (incomingCit > existingCit) {
    if ('citations' in existing || 'citations' in incoming) merged.citations = incomingCit;
    if ('citedBy' in existing || 'citedBy' in incoming) merged.citedBy = incomingCit;
  }

  // Fill in missing metadata from duplicate record
  if (!merged.abstract && incoming.abstract) merged.abstract = incoming.abstract;
  if ((!merged.url || merged.url === '#') && incoming.url && incoming.url !== '#') merged.url = incoming.url;
  if (!merged.pdf && incoming.pdf) merged.pdf = incoming.pdf;
  if (!merged.doi && incoming.doi) merged.doi = incoming.doi;
  if (!merged.venue && incoming.venue) merged.venue = incoming.venue;
  if ((!merged.date || merged.date === 'Unknown') && incoming.date && incoming.date !== 'Unknown') merged.date = incoming.date;
  if (!merged.year && incoming.year) merged.year = incoming.year;
  if ((!merged.authors || merged.authors === 'Unknown' || (Array.isArray(merged.authors) && merged.authors.length === 0)) && incoming.authors && incoming.authors !== 'Unknown') {
    merged.authors = incoming.authors;
  }
  if ((!Array.isArray(merged.authorList) || merged.authorList.length === 0) && Array.isArray(incoming.authorList) && incoming.authorList.length > 0) {
    merged.authorList = incoming.authorList;
  }
  return merged;
}

export function dedupeByTitle(items) {
  if (!Array.isArray(items)) return [];

  const titleIndex = new Map();
  const doiIndex = new Map();
  const results = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const titleKey = normalizeTitle(item.title);
    const doiKey = normalizeDoi(item.doi);
    const fallbackKey = item.type === 'patent' && item.url ? `patent:${item.url}` : '';
    if (!titleKey && !doiKey && !fallbackKey) continue;

    let matchIdx = -1;
    if (doiKey && doiIndex.has(doiKey)) {
      matchIdx = doiIndex.get(doiKey);
    } else if (titleKey && titleIndex.has(titleKey)) {
      matchIdx = titleIndex.get(titleKey);
    } else if (fallbackKey && titleIndex.has(fallbackKey)) {
      matchIdx = titleIndex.get(fallbackKey);
    }

    if (matchIdx >= 0) {
      results[matchIdx] = mergeRecord(results[matchIdx], item);
      if (doiKey && !doiIndex.has(doiKey)) doiIndex.set(doiKey, matchIdx);
      if (titleKey && !titleIndex.has(titleKey)) titleIndex.set(titleKey, matchIdx);
    } else {
      const idx = results.length;
      const entry = {
        ...item,
        sources: Array.isArray(item.sources)
          ? [...item.sources]
          : (item.source ? [item.source] : []),
      };
      results.push(entry);
      if (titleKey) titleIndex.set(titleKey, idx);
      if (fallbackKey) titleIndex.set(fallbackKey, idx);
      if (doiKey) doiIndex.set(doiKey, idx);
    }
  }

  return results;
}

export const dedupeResults = dedupeByTitle;
