/**
 * Raw signals -> "is the pose met?" per challenge.
 *
 * Every threshold lives in ONE config object (`DEFAULT_THRESHOLDS`) so calibration
 * (docs/calibration.md) only ever touches this file.
 *
 * Hysteresis: a pose becomes active once it passes its `enter` value and stays active
 * until it falls below its `exit` value. The sequencer keeps the active flag; this module
 * only answers both questions ("would it enter?" / "may it stay?") for one frame.
 */
import {
  CHALLENGES,
  type ChallengeId,
  type FaceChallengeId,
  type HandChallengeId,
} from '@grimix/shared';
import type { FaceSignals, FrameSignals, HandSignals } from './types.js';

/** Lower-bound threshold with hysteresis: enter at `>= enter`, stay while `>= exit`. */
export interface HysteresisThreshold {
  enter: number;
  exit: number;
}

export interface ThresholdConfig {
  /** Main score thresholds per pose (see `poseValue` for what the score is). */
  poses: Record<ChallengeId, HysteresisThreshold>;
  /**
   * Upper bound for the OTHER eye during a one-eye blink: the other eye's blink score must be
   * `< enter` to start and may rise up to `< exit` while holding (so `exit > enter` here).
   */
  blinkOtherEyeMax: HysteresisThreshold;
  /**
   * `brows_up` via the geometric `FaceSignals.browRaise` value (landmarks vs. per-session
   * baseline). `brows_up` is met if EITHER the blendshape value passes `poses.brows_up` OR
   * `browRaise` passes this. Optional for backward compatibility; default
   * `DEFAULT_THRESHOLDS.browRaise`.
   */
  browRaise?: HysteresisThreshold;
  /**
   * `false`: MediaPipe's `eyeBlinkLeft` is the person's own left eye (what the MediaPipe docs
   * state for unmirrored input; Grimix always feeds the unmirrored camera frame).
   * `true`: swap Left/Right blendshapes. Confirmed `false` on a phone and a PC at Haltepunkt 1.
   */
  mirrorBlendshapeSides: boolean;
}

/** Gesture category names of the canned MediaPipe gesture model per hand challenge. */
export const GESTURE_CATEGORY: Readonly<Record<HandChallengeId, string>> = {
  thumb_up: 'Thumb_Up',
  victory: 'Victory',
  open_palm: 'Open_Palm',
  closed_fist: 'Closed_Fist',
  i_love_you: 'ILoveYou',
  pointing_up: 'Pointing_Up',
};

/** Blendshape names relevant for the 5 face poses (for debug bars / recordings). */
export const RELEVANT_BLENDSHAPES = [
  'mouthSmileLeft',
  'mouthSmileRight',
  'eyeBlinkLeft',
  'eyeBlinkRight',
  'browInnerUp',
  'browOuterUpLeft',
  'browOuterUpRight',
  'jawOpen',
] as const;

/** All canned gesture categories of `gesture_recognizer.task`. */
export const GESTURE_CATEGORIES = [
  'None',
  'Closed_Fist',
  'Open_Palm',
  'Pointing_Up',
  'Thumb_Down',
  'Thumb_Up',
  'Victory',
  'ILoveYou',
] as const;

const FACE_DEFAULT: HysteresisThreshold = { enter: 0.5, exit: 0.35 };
const GESTURE_DEFAULT: HysteresisThreshold = { enter: 0.6, exit: 0.45 };

/** Start values from the concept; calibrate on real devices (docs/calibration.md). */
export const DEFAULT_THRESHOLDS: ThresholdConfig = {
  poses: {
    smile: { ...FACE_DEFAULT },
    blink_left: { ...FACE_DEFAULT },
    blink_right: { ...FACE_DEFAULT },
    // Blendshape path, value max(browInnerUp, mean browOuterUp*). Neutral faces stay < 0.08 in
    // the device recording, so 0.4 keeps a wide margin (docs/calibration.md).
    brows_up: { enter: 0.4, exit: 0.25 },
    mouth_open: { ...FACE_DEFAULT },
    thumb_up: { ...GESTURE_DEFAULT },
    victory: { ...GESTURE_DEFAULT },
    open_palm: { ...GESTURE_DEFAULT },
    closed_fist: { ...GESTURE_DEFAULT },
    i_love_you: { ...GESTURE_DEFAULT },
    pointing_up: { ...GESTURE_DEFAULT },
  },
  blinkOtherEyeMax: { enter: 0.3, exit: 0.45 },
  // browRaise 1.0 = +25 % brow height over the neutral baseline: enter at +12.5 %, exit +7.5 %.
  browRaise: { enter: 0.5, exit: 0.3 },
  mirrorBlendshapeSides: false,
};

/** Result of checking one pose against one frame. */
export interface PoseEvaluation {
  /** Main score of the pose (0..1), for progress bars and debugging. */
  value: number;
  /** The pose passes the entry thresholds (may become active). */
  enter: boolean;
  /** The pose passes the exit thresholds (may stay active if already active). */
  stay: boolean;
}

const NOT_MET: PoseEvaluation = { value: 0, enter: false, stay: false };

function score(map: Record<string, number>, key: string): number {
  return map[key] ?? 0;
}

/** Blink score of the person's own left/right eye, honouring `mirrorBlendshapeSides`. */
export function eyeBlink(
  signals: FaceSignals,
  side: 'left' | 'right',
  config: ThresholdConfig = DEFAULT_THRESHOLDS,
): number {
  const useLeftKey = (side === 'left') !== config.mirrorBlendshapeSides;
  return score(signals.blendshapes, useLeftKey ? 'eyeBlinkLeft' : 'eyeBlinkRight');
}

const DEFAULT_BROW_RAISE: HysteresisThreshold = { enter: 0.5, exit: 0.3 };

/** Blendshape part of `brows_up`: max(`browInnerUp`, mean of `browOuterUpLeft/Right`). */
export function browBlendshapeValue(signals: FaceSignals): number {
  const b = signals.blendshapes;
  const outer = (score(b, 'browOuterUpLeft') + score(b, 'browOuterUpRight')) / 2;
  return Math.max(score(b, 'browInnerUp'), outer);
}

function evaluateFace(
  id: FaceChallengeId,
  s: FaceSignals,
  config: ThresholdConfig,
): PoseEvaluation {
  const t = config.poses[id];
  const b = s.blendshapes;
  switch (id) {
    case 'smile': {
      const value = Math.min(score(b, 'mouthSmileLeft'), score(b, 'mouthSmileRight'));
      return { value, enter: value >= t.enter, stay: value >= t.exit };
    }
    case 'blink_left':
    case 'blink_right': {
      const side = id === 'blink_left' ? 'left' : 'right';
      const closed = eyeBlink(s, side, config);
      const other = eyeBlink(s, side === 'left' ? 'right' : 'left', config);
      const o = config.blinkOtherEyeMax;
      return {
        value: closed,
        enter: closed >= t.enter && other < o.enter,
        stay: closed >= t.exit && other < o.exit,
      };
    }
    case 'brows_up': {
      const blend = browBlendshapeValue(s);
      const geo = s.browRaise ?? 0;
      const g = config.browRaise ?? DEFAULT_BROW_RAISE;
      return {
        value: Math.max(blend, geo),
        enter: blend >= t.enter || geo >= g.enter,
        stay: blend >= t.exit || geo >= g.exit,
      };
    }
    case 'mouth_open': {
      const value = score(b, 'jawOpen');
      return { value, enter: value >= t.enter, stay: value >= t.exit };
    }
  }
}

function evaluateHand(
  id: HandChallengeId,
  s: HandSignals,
  config: ThresholdConfig,
): PoseEvaluation {
  const t = config.poses[id];
  const category = GESTURE_CATEGORY[id];
  const value = score(s.gestures, category);
  // A different gesture winning the frame never counts, whatever the target's score.
  const isTop = s.topGesture?.name === category;
  return { value, enter: isTop && value >= t.enter, stay: isTop && value >= t.exit };
}

/** Evaluates one pose for one frame. Signals from the wrong model or without detection never match. */
export function evaluatePose(
  id: ChallengeId,
  signals: FrameSignals | null | undefined,
  config: ThresholdConfig = DEFAULT_THRESHOLDS,
): PoseEvaluation {
  if (!signals || !signals.present) return NOT_MET;
  const model = CHALLENGES[id].model;
  if (model !== signals.model) return NOT_MET;
  if (signals.model === 'face') return evaluateFace(id as FaceChallengeId, signals, config);
  return evaluateHand(id as HandChallengeId, signals, config);
}

/**
 * Stateless convenience for "which poses are met right now" (dev page indicator):
 * uses the entry thresholds only.
 */
export function metPoses(
  signals: FrameSignals | null | undefined,
  config: ThresholdConfig = DEFAULT_THRESHOLDS,
): ChallengeId[] {
  return (Object.keys(CHALLENGES) as ChallengeId[]).filter(
    (id) => evaluatePose(id, signals, config).enter,
  );
}

/** Deep-merges partial overrides into a full threshold config. */
export function mergeThresholds(
  overrides: {
    poses?: Partial<Record<ChallengeId, Partial<HysteresisThreshold>>>;
    blinkOtherEyeMax?: Partial<HysteresisThreshold>;
    browRaise?: Partial<HysteresisThreshold>;
    mirrorBlendshapeSides?: boolean;
  } = {},
  base: ThresholdConfig = DEFAULT_THRESHOLDS,
): ThresholdConfig {
  const poses = { ...base.poses };
  for (const [id, t] of Object.entries(overrides.poses ?? {}) as [
    ChallengeId,
    Partial<HysteresisThreshold> | undefined,
  ][]) {
    poses[id] = { ...poses[id], ...t };
  }
  return {
    poses,
    blinkOtherEyeMax: { ...base.blinkOtherEyeMax, ...overrides.blinkOtherEyeMax },
    browRaise: { ...(base.browRaise ?? DEFAULT_BROW_RAISE), ...overrides.browRaise },
    mirrorBlendshapeSides: overrides.mirrorBlendshapeSides ?? base.mirrorBlendshapeSides,
  };
}
