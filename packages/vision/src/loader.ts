/**
 * Lazy loading of the MediaPipe WASM runtime and ONE model per challenge.
 *
 * - `@mediapipe/tasks-vision` is imported dynamically, only when a detector is requested.
 * - WASM comes from `${assetsBase}mediapipe/wasm/`, models from `${assetsBase}models/`.
 *   Both are self-hosted (see scripts/fetch-assets.mjs); nothing is fetched from Google/CDNs.
 * - Models are fetched manually so their size can be counted for the stats panel.
 * - GPU delegate first, automatic retry with CPU.
 */
import type { Delegate } from '@grimix/shared';
import {
  createFaceDetector,
  createHandDetector,
  type Detector,
  type DetectorOptions,
} from './detectors.js';
import type { ModelKind } from './types.js';

/** File names below `${assetsBase}models/`. */
export const MODEL_FILES: Readonly<Record<ModelKind, string>> = {
  face: 'face_landmarker.task',
  hand: 'gesture_recognizer.task',
};

export interface LoadProgress {
  model: ModelKind;
  loadedBytes: number;
  /** From `Content-Length`; null if the server did not send it. */
  totalBytes: number | null;
}

export interface LoadDetectorOptions extends DetectorOptions {
  model: ModelKind;
  /** Base URL under which `mediapipe/wasm/` and `models/` are served. Default `/`. */
  assetsBase?: string;
  /** Delegate to try first. Default 'GPU' (falls back to 'CPU' automatically). */
  delegate?: Delegate;
  onProgress?: (progress: LoadProgress) => void;
  signal?: AbortSignal;
  /** For tests. Default `globalThis.fetch`. */
  fetchImpl?: typeof fetch;
}

type VisionModule = typeof import('@mediapipe/tasks-vision');

let visionModulePromise: Promise<VisionModule> | null = null;

/** Dynamically imports the MediaPipe bundle once. Exposed for tests/preloading. */
export function importVision(): Promise<VisionModule> {
  visionModulePromise ??= import('@mediapipe/tasks-vision').catch((error: unknown) => {
    visionModulePromise = null;
    throw error;
  });
  return visionModulePromise;
}

export function normalizeBase(base: string): string {
  return base.endsWith('/') ? base : `${base}/`;
}

export function modelUrl(model: ModelKind, assetsBase = '/'): string {
  return `${normalizeBase(assetsBase)}models/${MODEL_FILES[model]}`;
}

export function wasmBaseUrl(assetsBase = '/'): string {
  return `${normalizeBase(assetsBase)}mediapipe/wasm`;
}

/** Fetches a model file into memory while counting bytes. */
export async function fetchModel(
  url: string,
  options: {
    model: ModelKind;
    onProgress?: (progress: LoadProgress) => void;
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
  },
): Promise<Uint8Array> {
  const doFetch = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const response = await doFetch(url, options.signal ? { signal: options.signal } : {});
  if (!response.ok) {
    throw new Error(`Failed to load model ${url}: HTTP ${response.status}`);
  }
  const lengthHeader = response.headers.get('content-length');
  const totalBytes = lengthHeader ? Number(lengthHeader) || null : null;
  const report = (loadedBytes: number) =>
    options.onProgress?.({ model: options.model, loadedBytes, totalBytes });

  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer());
    report(buffer.byteLength);
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  report(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    report(loaded);
  }
  const buffer = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return buffer;
}

/**
 * Creates a task with the preferred delegate and retries with the other one on failure.
 * Exported for tests; `create` receives a fresh copy of the model buffer per attempt.
 */
export async function createWithFallback<T>(
  preferred: Delegate,
  create: (delegate: Delegate) => Promise<T>,
): Promise<{ task: T; delegate: Delegate }> {
  try {
    return { task: await create(preferred), delegate: preferred };
  } catch (error) {
    if (preferred === 'CPU') throw error;
    console.warn('[grimix/vision] GPU delegate failed, falling back to CPU', error);
    return { task: await create('CPU'), delegate: 'CPU' };
  }
}

/** Loads the WASM runtime and the model for `model` and returns a ready `Detector`. */
export async function loadDetector(options: LoadDetectorOptions): Promise<Detector> {
  const assetsBase = options.assetsBase ?? '/';
  const preferred = options.delegate ?? 'GPU';
  const [vision, modelBuffer] = await Promise.all([
    importVision(),
    fetchModel(modelUrl(options.model, assetsBase), {
      model: options.model,
      ...(options.onProgress ? { onProgress: options.onProgress } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    }),
  ]);
  options.signal?.throwIfAborted();
  const fileset = await vision.FilesetResolver.forVisionTasks(wasmBaseUrl(assetsBase));
  const modelBytes = modelBuffer.byteLength;
  let attempt = 0;
  // MediaPipe may take ownership of the buffer, so every retry gets its own copy.
  const bufferFor = () => (attempt++ === 0 ? modelBuffer : modelBuffer.slice());

  if (options.model === 'face') {
    const { task, delegate } = await createWithFallback(preferred, (delegate) =>
      vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: bufferFor(), delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: false,
      }),
    );
    return createFaceDetector(task, delegate, modelBytes, detectorOptions(options));
  }

  const { task, delegate } = await createWithFallback(preferred, (delegate) =>
    vision.GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: bufferFor(), delegate },
      runningMode: 'VIDEO',
      numHands: 1,
      // Return the scores of all gesture categories (debug bars, recordings).
      cannedGesturesClassifierOptions: { maxResults: -1 },
    }),
  );
  return createHandDetector(task, delegate, modelBytes, detectorOptions(options));
}

function detectorOptions(options: LoadDetectorOptions): DetectorOptions {
  return {
    ...(options.frameInput ? { frameInput: options.frameInput } : {}),
    ...(options.browBaseline ? { browBaseline: options.browBaseline } : {}),
  };
}
