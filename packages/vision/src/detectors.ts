/**
 * Frame -> raw signals. Converts MediaPipe results into the plain-number `FrameSignals`
 * used by rules, sequencer, debug overlay and recordings.
 *
 * Only type imports from MediaPipe here, so this module never pulls in the WASM bundle.
 */
import type {
  FaceLandmarker,
  FaceLandmarkerResult,
  GestureRecognizer,
  GestureRecognizerResult,
  NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import type { Delegate } from '@grimix/shared';
import { createBrowTracker, type BrowBaselineConfig } from './brows.js';
import type {
  FaceSignals,
  FrameSignals,
  HandSignals,
  ModelKind,
  NormalizedPoint,
} from './types.js';

/** Anything MediaPipe accepts as a video frame (video, canvas, ImageBitmap, …). */
export type VideoFrameSource = TexImageSource;

/** A loaded model that turns frames into signals. Created by `loadDetector`. */
export interface Detector {
  readonly model: ModelKind;
  /** Delegate that actually loaded ('GPU', or 'CPU' after a fallback). */
  readonly delegate: Delegate;
  /** Size of the downloaded model file in bytes. */
  readonly modelBytes: number;
  /** Runs inference on one frame. `timestampMs` must increase monotonically. */
  detect(frame: VideoFrameSource, timestampMs: number): FrameSignals;
  /** Frees the WASM/GPU resources. The detector must not be used afterwards. */
  close(): void;
}

/**
 * How frames reach MediaPipe.
 * - `'direct'`: the source (e.g. the `<video>`) is passed as is.
 * - `'canvas'`: an `HTMLVideoElement` is first drawn into a 2D canvas at its intrinsic size
 *   (`videoWidth`×`videoHeight`) and the canvas is passed, i.e. MediaPipe sees exactly the
 *   pixels the browser paints for the preview. Other sources are passed as is.
 * - `'auto'` (default): `'canvas'` on the CPU delegate, `'direct'` on GPU. The CPU landmark
 *   offset reported at Haltepunkt 1 only appeared on CPU; see docs/DECISIONS.md.
 */
export type FrameInputMode = 'auto' | 'direct' | 'canvas';

export interface DetectorOptions {
  /** Default `'auto'`. */
  frameInput?: FrameInputMode;
  /** Face only: tuning of the geometric brow signal (`FaceSignals.browRaise`). */
  browBaseline?: BrowBaselineConfig;
}

interface FrameSize {
  width: number;
  height: number;
}

/** Intrinsic pixel size of a frame source (what MediaPipe uses), 0×0 if unknown. */
export function frameSize(frame: VideoFrameSource): FrameSize {
  const f = frame as Partial<{
    videoWidth: number;
    videoHeight: number;
    naturalWidth: number;
    naturalHeight: number;
    displayWidth: number;
    displayHeight: number;
    width: number;
    height: number;
  }>;
  if (f.videoWidth !== undefined) return { width: f.videoWidth, height: f.videoHeight ?? 0 };
  if (f.naturalWidth !== undefined) return { width: f.naturalWidth, height: f.naturalHeight ?? 0 };
  if (f.displayWidth !== undefined) return { width: f.displayWidth, height: f.displayHeight ?? 0 };
  return { width: f.width ?? 0, height: f.height ?? 0 };
}

function isVideoElement(frame: VideoFrameSource): frame is HTMLVideoElement {
  return typeof HTMLVideoElement !== 'undefined' && frame instanceof HTMLVideoElement;
}

type Canvas2D = OffscreenCanvas | HTMLCanvasElement;

function createCanvas(width: number, height: number): Canvas2D {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Returns a function that maps a frame to what is passed to MediaPipe. In canvas mode one
 * reusable canvas per detector holds the copy (no per-frame allocation).
 */
export function createFrameInput(
  mode: FrameInputMode,
  delegate: Delegate,
  options: {
    isVideo?: (frame: VideoFrameSource) => boolean;
    createCanvas?: typeof createCanvas;
  } = {},
): (frame: VideoFrameSource) => VideoFrameSource {
  const copy = mode === 'canvas' || (mode === 'auto' && delegate === 'CPU');
  if (!copy) return (frame) => frame;
  const isVideo = options.isVideo ?? isVideoElement;
  const make = options.createCanvas ?? createCanvas;
  let canvas: Canvas2D | null = null;
  let ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null;
  return (frame) => {
    if (!isVideo(frame)) return frame;
    const { width, height } = frameSize(frame);
    if (width <= 0 || height <= 0) return frame;
    if (!canvas || !ctx) {
      canvas = make(width, height);
      ctx = canvas.getContext('2d', { alpha: false }) as typeof ctx;
      if (!ctx) return frame;
    } else if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.drawImage(frame as CanvasImageSource, 0, 0, width, height);
    return canvas;
  };
}

function toPoints(landmarks: NormalizedLandmark[] | undefined): NormalizedPoint[] {
  if (!landmarks) return [];
  return landmarks.map((p) => ({ x: p.x, y: p.y, z: p.z }));
}

export function emptySignals(model: ModelKind): FrameSignals {
  return model === 'face'
    ? { model: 'face', present: false, blendshapes: {}, landmarks: [] }
    : {
        model: 'hand',
        present: false,
        gestures: {},
        topGesture: null,
        handedness: null,
        handednessScore: 0,
        landmarks: [],
      };
}

/** FaceLandmarker result (numFaces: 1, outputFaceBlendshapes: true) -> signals. */
export function faceResultToSignals(result: FaceLandmarkerResult): FaceSignals {
  const landmarks = result.faceLandmarks[0];
  const categories = result.faceBlendshapes[0]?.categories;
  if (!landmarks || landmarks.length === 0) {
    return { model: 'face', present: false, blendshapes: {}, landmarks: [] };
  }
  const blendshapes: Record<string, number> = {};
  for (const c of categories ?? []) blendshapes[c.categoryName] = c.score;
  return { model: 'face', present: true, blendshapes, landmarks: toPoints(landmarks) };
}

/** GestureRecognizer result (numHands: 1) -> signals. */
export function gestureResultToSignals(result: GestureRecognizerResult): HandSignals {
  const landmarks = result.landmarks[0];
  if (!landmarks || landmarks.length === 0) {
    return {
      model: 'hand',
      present: false,
      gestures: {},
      topGesture: null,
      handedness: null,
      handednessScore: 0,
      landmarks: [],
    };
  }
  const gestures: Record<string, number> = {};
  let topGesture: HandSignals['topGesture'] = null;
  for (const c of result.gestures[0] ?? []) {
    gestures[c.categoryName] = c.score;
    if (!topGesture || c.score > topGesture.score) {
      topGesture = { name: c.categoryName, score: c.score };
    }
  }
  const hand = result.handedness[0]?.[0];
  const handedness =
    hand?.categoryName === 'Left' || hand?.categoryName === 'Right' ? hand.categoryName : null;
  return {
    model: 'hand',
    present: true,
    gestures,
    topGesture,
    handedness,
    handednessScore: hand?.score ?? 0,
    landmarks: toPoints(landmarks),
  };
}

/**
 * Wraps a FaceLandmarker in the `Detector` interface. Adds the geometric `browRaise` signal;
 * its per-session baseline lives in this detector and is dropped on `close()`.
 */
export function createFaceDetector(
  landmarker: Pick<FaceLandmarker, 'detectForVideo' | 'close'>,
  delegate: Delegate,
  modelBytes: number,
  options: DetectorOptions = {},
): Detector {
  const input = createFrameInput(options.frameInput ?? 'auto', delegate);
  const brows = createBrowTracker(options.browBaseline);
  return {
    model: 'face',
    delegate,
    modelBytes,
    detect: (frame, timestampMs) => {
      const source = input(frame);
      const signals = faceResultToSignals(landmarker.detectForVideo(source, timestampMs));
      const { width, height } = frameSize(source);
      const aspect = width > 0 && height > 0 ? width / height : 1;
      signals.browRaise = brows.update(signals.landmarks, aspect, timestampMs);
      return signals;
    },
    close: () => {
      brows.reset();
      landmarker.close();
    },
  };
}

/** Wraps a GestureRecognizer in the `Detector` interface. */
export function createHandDetector(
  recognizer: Pick<GestureRecognizer, 'recognizeForVideo' | 'close'>,
  delegate: Delegate,
  modelBytes: number,
  options: DetectorOptions = {},
): Detector {
  const input = createFrameInput(options.frameInput ?? 'auto', delegate);
  return {
    model: 'hand',
    delegate,
    modelBytes,
    detect: (frame, timestampMs) =>
      gestureResultToSignals(recognizer.recognizeForVideo(input(frame), timestampMs)),
    close: () => recognizer.close(),
  };
}
