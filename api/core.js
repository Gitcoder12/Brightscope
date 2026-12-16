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

export function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>]/g, m => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;' }[m]));
}

export function truncate(str, len = 400) {
  if (!str) return '';
  return str.slice(0, len);
}
