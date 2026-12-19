#!/usr/bin/env node
/**
 * Prints the gzip size of the JavaScript the index page loads initially (all <script src> in
 * out/index.html) and fails if it exceeds the budget. Models, WASM and the lazily imported
 * widget / MediaPipe chunks are not part of the first load.
 *
 * Usage: node scripts/report-size.mjs <outDir> [budgetKb]
 */
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { gzipSync } from 'node:zlib';

const outDir = resolve(process.cwd(), process.argv[2] ?? 'out');
const budgetKb = Number(process.argv[3] ?? 200);
const html = await readFile(join(outDir, 'index.html'), 'utf8');
const tags = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)];
// `noModule` scripts (Next's legacy polyfills) are never loaded by module-capable browsers.
const modern = [...new Set(tags.filter((m) => !/\bnoModule\b/i.test(m[0])).map((m) => m[1]))];
const legacy = [...new Set(tags.filter((m) => /\bnoModule\b/i.test(m[0])).map((m) => m[1]))];

async function measure(sources) {
  let raw = 0;
  let gzip = 0;
  for (const src of sources) {
    const bytes = await readFile(join(outDir, decodeURIComponent(src.split('?')[0])));
    raw += bytes.byteLength;
    gzip += gzipSync(bytes, { level: 9 }).byteLength;
  }
  return { raw, gzip };
}

const { raw, gzip } = await measure(modern);
const old = await measure(legacy);
const kb = (n) => (n / 1024).toFixed(1);
console.log(
  `[size] index first-load JS: ${modern.length} scripts, ${kb(raw)} KB raw, ${kb(gzip)} KB gzip (budget ${budgetKb} KB)`,
);
console.log(`[size] + noModule polyfills for legacy browsers only: ${kb(old.gzip)} KB gzip`);
if (gzip / 1024 > budgetKb) {
  console.error('[size] first-load JS is over budget');
  process.exit(1);
}
