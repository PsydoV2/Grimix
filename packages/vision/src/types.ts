import type { ChallengeModel, Delegate } from '@grimix/shared';

/** Which MediaPipe task is running: FaceLandmarker ('face') or GestureRecognizer ('hand'). */
export type ModelKind = ChallengeModel;

/** A landmark in normalized image coordinates (0..1, origin top-left, NOT mirrored). */
export interface NormalizedPoint {
  x: number;
  y: number;
  z: number;
}

/** Raw per-frame output of the FaceLandmarker. */
export interface FaceSignals {
  model: 'face';
  /** `false` when no face was detected in this frame. */
  present: boolean;
  /**
   * All blendshape scores (0..1) by MediaPipe category name, e.g. `eyeBlinkLeft`.
   * MediaPipe reports Left/Right from the subject's perspective for unmirrored input.
   */
  blendshapes: Record<string, number>;
  /**
   * Geometric "brows raised" value (0..1) from the landmarks against a per-session neutral
   * baseline (see `brows.ts`); 0 during the first ~0.5 s of a session. Set by the face
   * detector; absent in hand-made signals and in recordings made before it existed.
   */
  browRaise?: number;
  /** 478 face landmarks for the debug mesh; empty when not present. */
  landmarks: NormalizedPoint[];
}

/** Raw per-frame output of the GestureRecognizer. */
export interface HandSignals {
  model: 'hand';
  /** `false` when no hand was detected in this frame. */
  present: boolean;
  /** Score per canned gesture category (e.g. `Thumb_Up`, `None`); all categories when available. */
  gestures: Record<string, number>;
  /** Highest scoring gesture category, `null` when not present. */
  topGesture: { name: string; score: number } | null;
  /** Handedness from the subject's perspective (for unmirrored input). */
  handedness: 'Left' | 'Right' | null;
  handednessScore: number;
  /** 21 hand landmarks for the skeleton overlay; empty when not present. */
  landmarks: NormalizedPoint[];
}

export type FrameSignals = FaceSignals | HandSignals;

/** Snapshot of the performance numbers shown in the live stats panel. */
export interface VisionStats {
  /** Detection frames per second (rolling window). */
  fps: number;
  /** Average inference time per frame in ms (rolling). */
  inferenceMs: number;
  delegate: Delegate;
  /** Bytes of the loaded model file. */
  modelBytes: number;
}
