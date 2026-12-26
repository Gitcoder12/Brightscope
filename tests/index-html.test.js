import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const indexHtml = readFileSync(join(process.cwd(), 'index.html'), 'utf8');

describe('index.html security and structural integrity', () => {
  it('parses inline script without syntax errors', () => {
    const matches = [...indexHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
    assert.ok(matches.length >= 1, 'Expected inline <script> in index.html');
    for (const m of matches) {
      assert.doesNotThrow(() => new vm.Script(m[1]));
    }
  });

  it('contains zero inline dynamic onclick handlers and zero innerHTML stripHtml sinks', () => {
    assert.equal(/onclick\s*=\s*"/i.test(indexHtml), false, 'Found inline onclick handler');
    assert.equal(/tmp\.innerHTML\s*=/.test(indexHtml), false, 'Found unsafe innerHTML sink in stripHtml');
  });

  it('does not contain the broken USPTO REST POST endpoint or undefined bioRxiv URL fallback', () => {
    assert.equal(indexHtml.includes('ppubs.uspto.gov/pubwebapps/rest/patent/search'), false);
    assert.equal(indexHtml.includes('biorxiv.org/content/${p.doi}'), false);
  });

  it('keeps public CORS proxy fallback strictly opt-in (unchecked by default)', () => {
    assert.match(indexHtml, /<input type="checkbox" id="proxyToggle">/);
    assert.equal(/id="proxyToggle"[^>]*checked/i.test(indexHtml), false);
  });
});
