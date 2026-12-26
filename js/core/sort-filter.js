function normalizeDateValue(item) {
  if (!item || typeof item !== 'object') return '';
  const raw = item.date ?? item.year ?? '';
  const str = String(raw).trim();
  if (!str || str.toLowerCase() === 'unknown') return '';
  return str;
}

export function sortByDate(items, newestFirst = true) {
  if (!Array.isArray(items)) return [];
  return [...items].sort((a, b) => {
    const da = normalizeDateValue(a);
    const db = normalizeDateValue(b);
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return newestFirst ? db.localeCompare(da) : da.localeCompare(db);
  });
}

export function sortByCitations(items) {
  if (!Array.isArray(items)) return [];
  return [...items].sort((a, b) => {
    const ca = Number(a?.citations ?? a?.citedBy ?? 0) || 0;
    const cb = Number(b?.citations ?? b?.citedBy ?? 0) || 0;
    return cb - ca;
  });
}

export function filterBySource(items, source) {
  if (!Array.isArray(items)) return [];
  if (!source) return [...items];
  return items.filter(item => item?.source === source || (Array.isArray(item?.sources) && item.sources.includes(source)));
}

export function filterByYear(items, year) {
  if (!Array.isArray(items)) return [];
  const target = parseInt(year, 10);
  if (!Number.isFinite(target)) return [...items];
  return items.filter(item => {
    const itemYear = Number.isInteger(item?.year)
      ? item.year
      : parseInt(String(item?.date || '').slice(0, 4), 10);
    return itemYear === target;
  });
}

export function filterByType(items, type) {
  if (!Array.isArray(items)) return [];
  if (!type) return [...items];
  return items.filter(item => item?.type === type);
}
