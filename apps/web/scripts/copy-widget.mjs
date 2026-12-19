#!/usr/bin/env node
/**
 * Copies the built widget (`@grimix/widget/dist`, ESM entry + lazy chunks) to `public/grimix/`.
 *
 * The page imports it at runtime from `/grimix/grimix-captcha.js` instead of bundling it:
 * MediaPipe contains a fully dynamic `import(url)` (used only inside module workers) that
 * Turbopack refuses to bundle, and serving the widget as a static file is exactly how a plain
 * HTML site would embed it. Run `pnpm --filter @grimix/widget build` first (`pnpm build` does).
 */
import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const target = resolve(process.cwd(), process.argv[2] ?? 'public/grimix');

let dist;
try {
  dist = dirname(fileURLToPath(import.meta.resolve('@grimix/widget')));
  await stat(join(dist, 'grimix-captcha.js'));
} catch {
  console.error(
    '[copy-widget] @grimix/widget is not built. Run: pnpm --filter @grimix/widget build',
  );
  process.exit(1);
}

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(dist, target, {
  recursive: true,
  // Types and source maps are not needed at runtime.
  filter: (src) => !src.includes(`${join(dist, 'types')}`) && !src.endsWith('.map'),
});
console.log(`[copy-widget] ${dist} -> ${target}`);
