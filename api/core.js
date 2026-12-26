// Shared utilities for all API wrappers

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const BASIC_ENTITY_MAP = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/**
 * Fetch a URL with an AbortController timeout.
 * Callers that also want body consumption covered by the same timeout should
 * prefer `fetchJsonWithTimeout` or `fetchTextWithTimeout`.
 */
export async function fetchWithTimeout(url, timeout = 10000, options = {}) {
  const controller = new AbortController();
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort(externalSignal.reason);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const id = setTimeout(() => controller.abort(new Error(`Request timed out after ${timeout}ms`)), timeout);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(id);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Fetch a URL and consume its body (`json` or `text`) under a single timeout
 * covering both response headers and body download/parsing.
 * Throws a descriptive Error on non-2xx HTTP responses or timeouts.
 */
async function fetchBodyWithTimeout(url, mode, timeout = 10000, options = {}) {
  const controller = new AbortController();
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort(externalSignal.reason);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const id = setTimeout(() => controller.abort(new Error(`Request timed out after ${timeout}ms`)), timeout);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    if (mode === 'json') {
      return await res.json();
    }
    return await res.text();
  } finally {
    clearTimeout(id);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function fetchJsonWithTimeout(url, timeout = 10000, options = {}) {
  return fetchBodyWithTimeout(url, 'json', timeout, options);
}

export function fetchTextWithTimeout(url, timeout = 10000, options = {}) {
  return fetchBodyWithTimeout(url, 'text', timeout, options);
}

/**
 * Escape HTML special characters for both text nodes and quoted attributes.
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"']/g, m => HTML_ESCAPE_MAP[m]);
}

/**
 * Strip HTML tags safely without executing scripts or image error handlers.
 */
export function stripHtml(str) {
  if (str === null || str === undefined) return '';
  const input = String(str);
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(input, 'text/html');
    return (doc.body?.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return input
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
      const lower = entity.toLowerCase();
      if (lower in BASIC_ENTITY_MAP) return BASIC_ENTITY_MAP[lower];
      if (lower.startsWith('#x')) {
        const cp = parseInt(lower.slice(2), 16);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : match;
      }
      if (lower.startsWith('#')) {
        const cp = parseInt(lower.slice(1), 10);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : match;
      }
      return match;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Validate an external URL and allow only http/https schemes.
 * Returns null if the URL is empty, malformed, or uses an unsafe scheme.
 */
export function safeUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function truncate(str, len = 400) {
  if (str === null || str === undefined) return '';
  return String(str).slice(0, len);
}

/**
 * Reconstruct plain text from an OpenAlex abstract_inverted_index object.
 */
export function invertedIndexToText(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (Number.isInteger(pos) && pos >= 0) {
        words[pos] = word;
      }
    }
  }
  return words.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}
