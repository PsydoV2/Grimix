/**
 * The ONLY place that imports `@grimix/vision` at runtime – dynamically, so the initial
 * widget bundle stays small. `@grimix/vision` itself imports MediaPipe dynamically too.
 */
export type VisionModule = typeof import('@grimix/vision');

let visionPromise: Promise<VisionModule> | null = null;

/** Loads `@grimix/vision` once (cached; retried after a failure). */
export function loadVision(): Promise<VisionModule> {
  visionPromise ??= import('@grimix/vision').catch((error: unknown) => {
    visionPromise = null;
    throw error;
  });
  return visionPromise;
}
