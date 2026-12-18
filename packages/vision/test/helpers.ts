import type { FaceSignals, FrameSignals, HandSignals } from '../src/index.js';
import { step, type SequencerState } from '../src/index.js';

export function face(blendshapes: Record<string, number>): FaceSignals {
  return { model: 'face', present: true, blendshapes, landmarks: [] };
}

export const NO_FACE: FaceSignals = {
  model: 'face',
  present: false,
  blendshapes: {},
  landmarks: [],
};

export const NEUTRAL_FACE = face({
  mouthSmileLeft: 0.05,
  mouthSmileRight: 0.05,
  eyeBlinkLeft: 0.05,
  eyeBlinkRight: 0.05,
  browInnerUp: 0.05,
  jawOpen: 0.02,
});

/** A hand where `name` wins with `score` and the rest goes to `None`. */
export function hand(name: string, score: number): HandSignals {
  const gestures: Record<string, number> = { None: 1 - score, [name]: score };
  const top = score >= 1 - score ? { name, score } : { name: 'None', score: 1 - score };
  return {
    model: 'hand',
    present: true,
    gestures,
    topGesture: top,
    handedness: 'Right',
    handednessScore: 0.98,
    landmarks: [],
  };
}

/** Feeds `signals` every `frameMs` from `fromMs` (inclusive) to `toMs` (inclusive). */
export function feed(
  state: SequencerState,
  signals: FrameSignals | null,
  fromMs: number,
  toMs: number,
  frameMs = 10,
): SequencerState {
  let s = state;
  for (let t = fromMs; t <= toMs; t += frameMs) s = step(s, signals, t);
  return s;
}
