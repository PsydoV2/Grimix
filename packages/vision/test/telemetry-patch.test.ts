import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * @mediapipe/tasks-vision 1.5.0 ships a usage logger that POSTs to odml.pa.googleapis.com.
 * Grimix must not make runtime requests to Google, so the package is patched
 * (patches/@mediapipe__tasks-vision@1.5.0.patch) to turn the logger's flush into a no-op.
 * This test fails if the patch is lost, e.g. after a version bump.
 */
describe('MediaPipe telemetry patch', () => {
  const require = createRequire(import.meta.url);
  const dir = dirname(require.resolve('@mediapipe/tasks-vision'));

  for (const file of ['vision_bundle.mjs', 'vision_bundle.cjs', 'vision_bundle.js']) {
    it(`neutralises the usage logger in ${file}`, () => {
      const source = readFileSync(join(dir, file), 'utf8');
      expect(source).toContain('flush(t,e){if(this.j=[],t?.(),!0)return;');
    });
  }
});
