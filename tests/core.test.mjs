import assert from "node:assert/strict";
import test from "node:test";

import { escapeHtml, fetchWithTimeout, truncate } from "../api/core.js";

test("fetchWithTimeout returns successful responses", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const response = await fetchWithTimeout("https://example.invalid");
    assert.equal(response.ok, true);
    assert.deepEqual(await response.json(), { ok: true });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchWithTimeout rejects non-success HTTP responses with status", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response("upstream failed", { status: 503, statusText: "Service Unavailable" });
    await assert.rejects(
      fetchWithTimeout("https://example.invalid"),
      (error) => error.status === 503 && /HTTP 503/.test(error.message),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchWithTimeout aborts requests that exceed the deadline", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("request aborted")), {
          once: true,
        });
      });
    await assert.rejects(fetchWithTimeout("https://example.invalid", 5), /aborted/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("escapeHtml escapes text-node and quoted-attribute metacharacters", () => {
  assert.equal(escapeHtml("<tag>&"), "&lt;tag&gt;&amp;");
  const malicious = `" onmouseover="alert(1)'`;
  assert.equal(escapeHtml(malicious), "&quot; onmouseover=&quot;alert(1)&#39;");
});

test("escapeHtml safely converts non-string values", () => {
  assert.equal(escapeHtml(0), "0");
  assert.equal(escapeHtml(false), "false");
  assert.equal(escapeHtml(null), "");
});

test("truncate respects the requested character limit", () => {
  assert.equal(truncate("abcdefgh", 4), "abcd");
});

test("truncate handles non-string values and invalid limits", () => {
  assert.equal(truncate(123456, 3), "123");
  assert.equal(truncate("abcdefgh", -2), "");
  assert.equal(truncate("abcdefgh", Number.NaN), "abcdefgh");
});
