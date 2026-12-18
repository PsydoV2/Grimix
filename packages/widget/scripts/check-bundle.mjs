#!/usr/bin/env node
/**
 * Post-build guard: the initial widget bundle (entry + statically imported chunks) must not
 * contain MediaPipe or @grimix/vision code – those are loaded lazily after "Start".
 * Prints the gzip sizes of the initial bundle and of the lazy chunks.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const entry = join(dist, 'grimix-captcha.js');
// MediaPipe, @grimix/vision internals and zod (validated by hand in the initial bundle).
const FORBIDDEN = [
  /FaceLandmarker/,
  /GestureRecognizer/,
  /vision_wasm/,
  /Failed to load model/,
  /ZodError/,
];
const STATIC_IMPORT = /\b(?:import|export)\s*(?:[^'"()]*?from\s*)?["'](\.[^"']+)["']/g;

const seen = new Set();
const queue = [entry];
while (queue.length > 0) {
  const file = queue.shift();
  if (seen.has(file)) continue;
  seen.add(file);
  const code = readFileSync(file, 'utf8');
  for (const match of code.matchAll(STATIC_IMPORT)) queue.push(join(dirname(file), match[1]));
}

const kb = (bytes) => `${(bytes / 1024).toFixed(2)} KB`;
let total = 0;
let failed = false;
console.log('Initial bundle (gzip):');
for (const file of seen) {
  const code = readFileSync(file);
  const gz = gzipSync(code, { level: 9 }).byteLength;
  total += gz;
  console.log(`  ${relative(dist, file).padEnd(40)} ${kb(gz)}`);
  for (const pattern of FORBIDDEN) {
    if (pattern.test(code.toString('utf8'))) {
      console.error(`  ✗ ${relative(dist, file)} contains ${pattern} – must be lazy!`);
      failed = true;
    }
  }
}
console.log(`  ${'total'.padEnd(40)} ${kb(total)}`);

console.log('Lazy chunks (gzip):');
for (const name of readdirSync(join(dist, 'chunks')).filter((f) => f.endsWith('.js'))) {
  const file = join(dist, 'chunks', name);
  if (seen.has(file)) continue;
  console.log(
    `  ${('chunks/' + name).padEnd(40)} ${kb(gzipSync(readFileSync(file), { level: 9 }).byteLength)}`,
  );
}
if (failed) process.exit(1);
