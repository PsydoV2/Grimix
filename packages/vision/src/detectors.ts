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

/** Wraps a FaceLandmarker in the `Detector` interface. */
export function createFaceDetector(
  landmarker: Pick<FaceLandmarker, 'detectForVideo' | 'close'>,
  delegate: Delegate,
  modelBytes: number,
): Detector {
  return {
    model: 'face',
    delegate,
    modelBytes,
    detect: (frame, timestampMs) =>
      faceResultToSignals(landmarker.detectForVideo(frame, timestampMs)),
    close: () => landmarker.close(),
  };
}

/** Wraps a GestureRecognizer in the `Detector` interface. */
export function createHandDetector(
  recognizer: Pick<GestureRecognizer, 'recognizeForVideo' | 'close'>,
  delegate: Delegate,
  modelBytes: number,
): Detector {
  return {
    model: 'hand',
    delegate,
    modelBytes,
    detect: (frame, timestampMs) =>
      gestureResultToSignals(recognizer.recognizeForVideo(frame, timestampMs)),
    close: () => recognizer.close(),
  };
}
