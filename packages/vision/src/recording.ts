/**
 * Signal recordings: per-frame numbers only (timestamps, scores, presence, the derived
 * `browRaise`). No images and no landmarks. Exported by the dev page ("Record signals") and replayed in tests.
 */
import type { Delegate } from '@grimix/shared';
import { emptySignals } from './detectors.js';
import type { FrameSignals, ModelKind } from './types.js';

export interface RecordedFrame {
  /** Milliseconds since the recording started. */
  t: number;
  present: boolean;
  /** Face: blendshape scores. */
  blendshapes?: Record<string, number>;
  /** Face: geometric brow signal (`FaceSignals.browRaise`), if the detector provided it. */
  browRaise?: number;
  /** Hand: gesture scores. */
  gestures?: Record<string, number>;
  /** Hand: handedness from the subject's perspective. */
  handedness?: 'Left' | 'Right' | null;
}

export interface SignalRecording {
  version: 1;
  model: ModelKind;
  createdAt: string;
  delegate?: Delegate;
  /** Free text, e.g. "blink left 3x, then right 3x". */
  note?: string;
  frames: RecordedFrame[];
}

const round = (n: number) => Math.round(n * 10_000) / 10_000;

function roundAll(map: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(map)) out[k] = round(v);
  return out;
}

/** Strips a frame down to the numbers worth recording. */
export function toRecordedFrame(signals: FrameSignals, t: number): RecordedFrame {
  if (!signals.present) return { t: Math.round(t), present: false };
  if (signals.model === 'face') {
    return {
      t: Math.round(t),
      present: true,
      blendshapes: roundAll(signals.blendshapes),
      ...(signals.browRaise !== undefined ? { browRaise: round(signals.browRaise) } : {}),
    };
  }
  return {
    t: Math.round(t),
    present: true,
    gestures: roundAll(signals.gestures),
    handedness: signals.handedness,
  };
}

/** Rebuilds `FrameSignals` (without landmarks) from a recorded frame. */
export function fromRecordedFrame(model: ModelKind, frame: RecordedFrame): FrameSignals {
  if (!frame.present) return emptySignals(model);
  if (model === 'face') {
    return {
      model: 'face',
      present: true,
      blendshapes: { ...frame.blendshapes },
      ...(frame.browRaise !== undefined ? { browRaise: frame.browRaise } : {}),
      landmarks: [],
    };
  }
  const gestures = { ...frame.gestures };
  let topGesture: { name: string; score: number } | null = null;
  for (const [name, score] of Object.entries(gestures)) {
    if (!topGesture || score > topGesture.score) topGesture = { name, score };
  }
  return {
    model: 'hand',
    present: true,
    gestures,
    topGesture,
    handedness: frame.handedness ?? null,
    handednessScore: frame.handedness ? 1 : 0,
    landmarks: [],
  };
}
