#!/usr/bin/env node
/**
 * Puts the MediaPipe runtime assets into a public folder so they are served from our own
 * origin (no runtime requests to Google or CDNs):
 *
 *   <target>/mediapipe/wasm/  <- copied from node_modules/@mediapipe/tasks-vision/wasm
 *   <target>/models/*.task    <- downloaded ONCE from storage.googleapis.com (cached)
 *
 * Usage: node fetch-assets.mjs <targetPublicDir>
 * This build/setup-time download is the only contact with Google.
 */
import { copyFile, mkdir, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';

/** float16 models, pinned to version 1 for reproducible builds. */
export const MODELS = {
  'face_landmarker.task':
    'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  'gesture_recognizer.task':
    'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
};

/** Only the vision runtime is needed (the mask tracker files are not used by Grimix). */
const WASM_FILE_PATTERN = /^vision_wasm_.*\.(js|wasm)$/;

async function exists(path) {
  try {
    return (await stat(path)).size > 0;
  } catch {
    return false;
  }
}

function findWasmDir() {
  const require = createRequire(import.meta.url);
  // The package does not export package.json; its main entry lives in the package root.
  const entry = require.resolve('@mediapipe/tasks-vision');
  return join(dirname(entry), 'wasm');
}

async function copyWasm(target) {
  const source = findWasmDir();
  const dest = join(target, 'mediapipe', 'wasm');
  await mkdir(dest, { recursive: true });
  const files = (await readdir(source)).filter((f) => WASM_FILE_PATTERN.test(f));
  if (files.length === 0) throw new Error(`No vision WASM files found in ${source}`);
  for (const file of files) {
    const from = join(source, file);
    const to = join(dest, file);
    const [a, b] = await Promise.all([stat(from), stat(to).catch(() => null)]);
    if (b && b.size === a.size && b.mtimeMs >= a.mtimeMs) continue;
    await copyFile(from, to);
  }
  console.log(`[fetch-assets] WASM: ${files.length} files -> ${dest}`);
}

async function downloadModels(target) {
  const dest = join(target, 'models');
  await mkdir(dest, { recursive: true });
  for (const [file, url] of Object.entries(MODELS)) {
    const to = join(dest, file);
    if (await exists(to)) {
      console.log(`[fetch-assets] model cached: ${file}`);
      continue;
    }
    console.log(`[fetch-assets] downloading ${url}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    // Write to a temp file first so an interrupted download is never mistaken for a cache hit.
    const tmp = `${to}.part`;
    await writeFile(tmp, bytes);
    await rename(tmp, to);
    console.log(`[fetch-assets] model saved: ${file} (${(bytes.byteLength / 1e6).toFixed(1)} MB)`);
  }
}

async function main() {
  const targetArg = process.argv[2];
  if (!targetArg) {
    console.error('Usage: fetch-assets.mjs <targetPublicDir>');
    process.exit(1);
  }
  const target = resolve(process.cwd(), targetArg);
  await copyWasm(target);
  await downloadModels(target);
}

main().catch((error) => {
  console.error('[fetch-assets]', error instanceof Error ? error.message : error);
  process.exit(1);
});
