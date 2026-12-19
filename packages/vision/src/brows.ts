/**
 * Geometric "brows raised" signal from the face landmarks, as a fallback for MediaPipe's
 * `browInnerUp` / `browOuterUp*` blendshapes, which stay near 0 for many people (glasses,
 * low brows; see docs/calibration.md).
 *
 * 1. `browEyeRatio`: distance of each brow (mean of its upper and lower contour) from the line
 *    through the eye corners, divided by the outer eye-corner distance, averaged over both sides.
 *    Corners do not move when the brows go up or the eyes widen/blink, the ratio does not
 *    depend on the distance to the camera, and the 3D point-to-line distance makes it robust
 *    to head roll and yaw.
 * 2. `updateBrowBaseline`: a per-session neutral baseline (pure, state in / state out). It
 *    settles during a short warm-up, follows a lower ratio quickly (brows relaxed further),
 *    follows a slightly higher one slowly, and is frozen while the brows are clearly raised.
 * 3. `browRaise` = (ratio / baseline - 1) / `fullRaise`, clamped to 0..1.
 *
 * The face detector keeps one `BrowTracker` per detector (reset on `close()`), so rules and
 * sequencer stay pure: they only see the resulting number in `FaceSignals.browRaise`.
 */
import type { NormalizedPoint } from './types.js';

/** Face mesh indices (MediaPipe 478-point topology). "Right" = the subject's right. */
export const BROW_LANDMARKS = {
  /** Upper and lower contour of the subject's right brow (image left in unmirrored frame). */
  rightBrow: [70, 63, 105, 66, 107, 46, 53, 52, 65, 55],
  /** Upper and lower contour of the subject's left brow. */
  leftBrow: [300, 293, 334, 296, 336, 276, 283, 282, 295, 285],
  rightEyeOuter: 33,
  rightEyeInner: 133,
  leftEyeInner: 362,
  leftEyeOuter: 263,
} as const;

type Vec3 = readonly [number, number, number];

function toVec(p: NormalizedPoint, aspect: number): Vec3 {
  // Normalized x and z are relative to the image width, y to its height: scale to one unit.
  return [p.x * aspect, p.y, p.z * aspect];
}

function mean(points: readonly NormalizedPoint[], ids: readonly number[], aspect: number): Vec3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const id of ids) {
    const [px, py, pz] = toVec(points[id]!, aspect);
    x += px;
    y += py;
    z += pz;
  }
  return [x / ids.length, y / ids.length, z / ids.length];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Distance of `p` from the line through `a` and `b`. */
function distanceToLine(p: Vec3, a: Vec3, b: Vec3): number {
  const ab = sub(b, a);
  const l = len(ab);
  return l === 0 ? 0 : len(cross(sub(p, a), ab)) / l;
}

/**
 * Brow height relative to the eyes (scale-free, ~0.2–0.4 for a neutral face), or `null` if the
 * landmarks are missing/degenerate. `aspect` = frame width / height (landmarks are normalized
 * per axis).
 */
export function browEyeRatio(landmarks: readonly NormalizedPoint[], aspect = 1): number | null {
  if (landmarks.length < 468) return null;
  const L = BROW_LANDMARKS;
  const v = (id: number) => toVec(landmarks[id]!, aspect);
  const rOuter = v(L.rightEyeOuter);
  const rInner = v(L.rightEyeInner);
  const lInner = v(L.leftEyeInner);
  const lOuter = v(L.leftEyeOuter);
  const scale = len(sub(lOuter, rOuter));
  if (!(scale > 1e-6)) return null;
  // Each brow against the line through both outer eye corners, and against its own eye's
  // corners, averaged: the common line is roll-proof, the per-eye line is local.
  const right = mean(landmarks, L.rightBrow, aspect);
  const left = mean(landmarks, L.leftBrow, aspect);
  const dRight =
    (distanceToLine(right, rOuter, lOuter) + distanceToLine(right, rOuter, rInner)) / 2;
  const dLeft = (distanceToLine(left, rOuter, lOuter) + distanceToLine(left, lInner, lOuter)) / 2;
  return (dRight + dLeft) / 2 / scale;
}

export interface BrowBaselineConfig {
  /** Relative increase over the baseline that maps to `browRaise` 1.0. */
  fullRaise: number;
  /** Face time before `browRaise` is reported (baseline settles meanwhile). */
  warmupMs: number;
  /** Time constant for following a LOWER ratio (relaxing further). */
  downTauMs: number;
  /** Time constant for following a slightly HIGHER ratio (drift). */
  upTauMs: number;
  /** Relative increase above which the baseline is frozen (brows considered raised). */
  freezeAbove: number;
  /** Without a face for this long the baseline starts over (maybe another person). */
  resetAfterMs: number;
}

export const DEFAULT_BROW_BASELINE: BrowBaselineConfig = {
  fullRaise: 0.25,
  warmupMs: 500,
  downTauMs: 300,
  upTauMs: 4000,
  freezeAbove: 0.05,
  resetAfterMs: 2000,
};

export interface BrowBaselineState {
  /** Current neutral ratio, `null` before the first face. */
  baseline: number | null;
  /** When the current baseline started (first face frame). */
  sinceMs: number;
  /** Last frame with a face. */
  lastSeenMs: number;
}

export const INITIAL_BROW_BASELINE: BrowBaselineState = {
  baseline: null,
  sinceMs: 0,
  lastSeenMs: 0,
};

/**
 * Pure baseline update. `ratio` is `browEyeRatio` of this frame (`null` = no face).
 * Returns the new state and `browRaise` (0..1) for this frame.
 */
export function updateBrowBaseline(
  state: BrowBaselineState,
  ratio: number | null,
  nowMs: number,
  config: BrowBaselineConfig = DEFAULT_BROW_BASELINE,
): { state: BrowBaselineState; browRaise: number } {
  if (ratio === null || !(ratio > 0)) {
    const expired = state.baseline !== null && nowMs - state.lastSeenMs > config.resetAfterMs;
    return { state: expired ? INITIAL_BROW_BASELINE : state, browRaise: 0 };
  }
  if (state.baseline === null || nowMs - state.lastSeenMs > config.resetAfterMs) {
    return { state: { baseline: ratio, sinceMs: nowMs, lastSeenMs: nowMs }, browRaise: 0 };
  }
  const dt = Math.min(Math.max(nowMs - state.lastSeenMs, 0), 1000);
  const warm = nowMs - state.sinceMs >= config.warmupMs;
  const rel = ratio / state.baseline - 1;
  let tau: number | null;
  if (!warm || rel < 0) tau = config.downTauMs;
  else if (rel < config.freezeAbove) tau = config.upTauMs;
  else tau = null; // raised: keep the neutral baseline
  const baseline =
    tau === null
      ? state.baseline
      : state.baseline + (1 - Math.exp(-dt / tau)) * (ratio - state.baseline);
  const next = { baseline, sinceMs: state.sinceMs, lastSeenMs: nowMs };
  if (!warm) return { state: next, browRaise: 0 };
  const raise = (ratio / baseline - 1) / config.fullRaise;
  return { state: next, browRaise: Math.min(1, Math.max(0, raise)) };
}

/** Stateful wrapper used by the face detector (one per detector/session). */
export interface BrowTracker {
  /** Feeds one frame (landmarks empty = no face) and returns `browRaise` (0..1). */
  update(landmarks: readonly NormalizedPoint[], aspect: number, nowMs: number): number;
  reset(): void;
  readonly state: BrowBaselineState;
}

export function createBrowTracker(config: BrowBaselineConfig = DEFAULT_BROW_BASELINE): BrowTracker {
  let state = INITIAL_BROW_BASELINE;
  return {
    update(landmarks, aspect, nowMs) {
      const r = updateBrowBaseline(state, browEyeRatio(landmarks, aspect), nowMs, config);
      state = r.state;
      return r.browRaise;
    },
    reset() {
      state = INITIAL_BROW_BASELINE;
    },
    get state() {
      return state;
    },
  };
}
