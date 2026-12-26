#!/usr/bin/env node
// Lightweight syntax and static-safety checker with zero external dependencies.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(['.git', 'node_modules', 'dist', 'build']);

function collectFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (IGNORE_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      collectFiles(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

let failures = 0;

// 1. Syntax-check every .js and .mjs file via `node --check`
const allFiles = collectFiles(ROOT);
const jsFiles = allFiles.filter(f => extname(f) === '.js' || extname(f) === '.mjs');
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    console.error(`SYNTAX ERROR in ${file}:\n${err.stderr?.toString() || err.message}`);
    failures++;
  }
}

// 2. Extract and parse inline <script> blocks from index.html
const indexHtml = readFileSync(join(ROOT, 'index.html'), 'utf8');
const scriptMatches = [...indexHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
if (scriptMatches.length === 0) {
  console.error('index.html has no <script> block');
  failures++;
}
scriptMatches.forEach((match, idx) => {
  try {
    new vm.Script(match[1], { filename: `index.html#script-${idx}` });
  } catch (err) {
    console.error(`SYNTAX ERROR in index.html <script #${idx}>: ${err.message}`);
    failures++;
  }
});

// 3. Guard against inline dynamic onclick or unsafe innerHTML stripHtml regressions in index.html
if (/onclick\s*=\s*"/i.test(indexHtml)) {
  console.error('SECURITY REGRESSION: index.html contains inline onclick="..." handlers');
  failures++;
}
if (/tmp\.innerHTML\s*=/.test(indexHtml)) {
  console.error('SECURITY REGRESSION: index.html uses unsafe div.innerHTML in stripHtml');
  failures++;
}

// 4. Verify .env.example is a clean env template (not misplaced Python/Flask code)
const envExample = readFileSync(join(ROOT, '.env.example'), 'utf8');
if (/^\s*(import |from flask )/m.test(envExample)) {
  console.error('CONFIG ERROR: .env.example contains Python code instead of env vars');
  failures++;
}

if (failures > 0) {
  console.error(`\nCheck failed with ${failures} error(s).`);
  process.exit(1);
}

console.log(`Syntax & static safety checks passed (${jsFiles.length} JS/MJS files + index.html + .env.example).`);
