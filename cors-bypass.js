// Opt-in CORS proxy helper.
// Never silently monkeypatches global window.fetch or routes user queries
// through an untrusted third-party proxy unless explicitly invoked.

/**
 * Validate and build a proxied URL for explicit opt-in use.
 * Relative URLs, localhost/127.0.0.1 URLs, and URLs already prefixed with
 * `proxyPrefix` are returned unchanged.
 */
export function buildProxiedUrl(input, proxyPrefix = '') {
  const rawUrl = typeof input === 'string'
    ? input
    : (input instanceof URL ? input.href : (input && typeof input.url === 'string' ? input.url : ''));

  if (!rawUrl || !proxyPrefix || typeof proxyPrefix !== 'string') {
    return rawUrl;
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    // Relative path — do not proxy
    return rawUrl;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return rawUrl;
  }
  if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1') {
    return rawUrl;
  }
  if (rawUrl.startsWith(proxyPrefix)) {
    return rawUrl;
  }

  const trimmedPrefix = proxyPrefix.trim();
  const needsEncoding = trimmedPrefix.includes('?');
  return trimmedPrefix + (needsEncoding ? encodeURIComponent(rawUrl) : rawUrl);
}

/**
 * Create an explicit opt-in fetch wrapper that routes eligible external HTTP(S)
 * requests through a caller-configured proxy prefix.
 */
export function createProxiedFetch(proxyPrefix, baseFetch = globalThis.fetch) {
  if (typeof baseFetch !== 'function') {
    throw new TypeError('baseFetch must be a function');
  }
  return function proxiedFetch(input, options = {}) {
    const target = buildProxiedUrl(input, proxyPrefix);
    if (typeof Request !== 'undefined' && input instanceof Request && target !== input.url) {
      return baseFetch(new Request(target, input), options);
    }
    return baseFetch(target || input, options);
  };
}
