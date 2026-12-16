// Shared utilities for all API wrappers
export async function fetchWithTimeout(url, timeout = 10000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(id);
    if (!res.ok) {
      const error = new Error(`HTTP ${res.status} ${res.statusText || 'request failed'}`);
      error.status = res.status;
      throw error;
    }
    return res;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

export function truncate(value, length = 400) {
  const text = String(value ?? '');
  const limit = Number.isFinite(length) ? Math.max(0, Math.floor(length)) : 400;
  return text.slice(0, limit);
}
