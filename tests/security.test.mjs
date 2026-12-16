import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

function loadSafeHttpUrl(source) {
  const match = source.match(/function safeHttpUrl\(value\) \{[\s\S]*?\n\}/);
  assert.ok(match, "index.html must define the safeHttpUrl validator");
  return new Function("URL", `${match[0]}; return safeHttpUrl;`)(URL);
}

test("dashboard accepts absolute HTTP and HTTPS links", () => {
  const safeHttpUrl = loadSafeHttpUrl(html);
  assert.equal(safeHttpUrl("https://example.com/paper?id=1"), "https://example.com/paper?id=1");
  assert.equal(safeHttpUrl("http://example.com/patent"), "http://example.com/patent");
});

test("dashboard rejects active, local, relative, and credential-bearing URLs", () => {
  const safeHttpUrl = loadSafeHttpUrl(html);
  for (const value of [
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    "//example.com/paper",
    "/relative/paper",
    "https://user:password@example.com/paper",
    "",
    null,
  ]) {
    assert.equal(safeHttpUrl(value), "", String(value));
  }
});

test("external API links are passed through the URL validator", () => {
  assert.match(html, /const safeUrl = safeHttpUrl\(r\.url\)/);
  assert.match(html, /const safePdf = safeHttpUrl\(r\.pdf\)/);
  assert.match(html, /const safeScholarUrl = safeHttpUrl\(r\.scholarUrl\)/);
  assert.doesNotMatch(html, /window\.open\('\$\{escapeHtml\(/);
});

test("API-derived author, topic, and source values do not form inline handlers", () => {
  assert.match(html, /data-search="\$\{escapeHtml\(name\)\}"/);
  assert.match(html, /data-search="\$\{escapeHtml\(word\)\}"/);
  assert.match(html, /data-source="\$\{escapeHtml\(src\)\}"/);
  assert.doesNotMatch(html, /onclick="searchFor\(\$\{JSON\.stringify/);
  assert.doesNotMatch(html, /onclick="toggleSourceFilter\('/);
});


function loadStripHtml(source) {
  const match = source.match(/function stripHtml\(value\) \{[\s\S]*?\n\}/);
  assert.ok(match, "index.html must define the stripHtml helper");
  return new Function(`${match[0]}; return stripHtml;`)();
}

test("abstract HTML is stripped without creating DOM nodes or loading remote resources", () => {
  const stripHtml = loadStripHtml(html);
  const result = stripHtml(
    '<p>Safe &amp; useful</p><img src="https://tracker.example/pixel">' +
    '<script>globalThis.compromised = true</script>'
  );

  assert.equal(result, "Safe & useful");
  assert.doesNotMatch(result, /<script|<img|tracker\.example/);
  assert.doesNotMatch(html, /tmp\.innerHTML\s*=\s*s/);
});

test("stripHtml handles numeric and named entities safely", () => {
  const stripHtml = loadStripHtml(html);
  assert.equal(
    stripHtml('<p>Rock &amp; Roll&nbsp;&#x1F3B8;</p>'),
    "Rock & Roll 🎸",
  );
});
