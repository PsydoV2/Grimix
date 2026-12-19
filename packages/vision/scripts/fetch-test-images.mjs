#!/usr/bin/env node
/**
 * Dev-only: downloads a few MediaPipe sample images (Apache-2.0, mediapipe-assets bucket) into
 * dev/public/test-images/ for the landmark offset harness (dev/offset.html). Not used at runtime
 * and not committed.
 */
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://storage.googleapis.com/mediapipe-assets/';
const FILES = ['portrait.jpg', 'thumb_up.jpg', 'victory.jpg', 'pointing_up.jpg'];
const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'dev', 'public', 'test-images');

await mkdir(target, { recursive: true });
for (const file of FILES) {
  const dest = join(target, file);
  try {
    if ((await stat(dest)).size > 0) continue;
  } catch {
    // missing -> download
  }
  const response = await fetch(BASE + file);
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  await writeFile(dest, new Uint8Array(await response.arrayBuffer()));
  console.log(`downloaded ${file}`);
}
