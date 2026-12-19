import { describe, expect, it } from 'vitest';
import {
  BROW_LANDMARKS,
  DEFAULT_BROW_BASELINE,
  DEFAULT_THRESHOLDS,
  INITIAL_BROW_BASELINE,
  browEyeRatio,
  createBrowTracker,
  evaluatePose,
  mergeThresholds,
  updateBrowBaseline,
  type NormalizedPoint,
} from '../src/index.js';
import { face } from './helpers.js';

interface FaceGeometry {
  /** Face centre (between the eyes) in normalized image coordinates. */
  cx?: number;
  cy?: number;
  /** Outer eye-corner distance in image-height units (head distance). */
  iod?: number;
  /** Brow height above the eye line in IOD units (~0.25 neutral). */
  brow?: number;
  /** Head roll in radians. */
  roll?: number;
  /** Frame width / height. */
  aspect?: number;
}

/** 478 synthetic landmarks with eye corners and brows placed as described. */
function syntheticFace({
  cx = 0.5,
  cy = 0.45,
  iod = 0.3,
  brow = 0.25,
  roll = 0,
  aspect = 4 / 3,
}: FaceGeometry = {}): NormalizedPoint[] {
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  // (u, v) in IOD units relative to the eye centre, v up; -> normalized image coords.
  const at = (u: number, v: number): NormalizedPoint => {
    const x = (u * cos + v * sin) * iod;
    const y = (u * sin - v * cos) * iod;
    return { x: cx + x / aspect, y: cy + y, z: 0 };
  };
  const pts: NormalizedPoint[] = Array.from({ length: 478 }, () => at(0, -0.5));
  const L = BROW_LANDMARKS;
  pts[L.rightEyeOuter] = at(-0.5, 0);
  pts[L.rightEyeInner] = at(-0.17, 0);
  pts[L.leftEyeInner] = at(0.17, 0);
  pts[L.leftEyeOuter] = at(0.5, 0);
  // Upper contour a bit above, lower contour a bit below the brow height.
  L.rightBrow.forEach((id, i) => {
    pts[id] = at(-0.55 + (i % 5) * 0.09, brow + (i < 5 ? 0.03 : -0.03));
  });
  L.leftBrow.forEach((id, i) => {
    pts[id] = at(0.55 - (i % 5) * 0.09, brow + (i < 5 ? 0.03 : -0.03));
  });
  return pts;
}

/** Feeds a geometry every `frameMs` for `ms` and returns the browRaise values. */
function run(
  tracker: ReturnType<typeof createBrowTracker>,
  geometry: FaceGeometry,
  fromMs: number,
  ms: number,
  frameMs = 50,
): number[] {
  const aspect = geometry.aspect ?? 4 / 3;
  const out: number[] = [];
  for (let t = fromMs; t < fromMs + ms; t += frameMs) {
    out.push(tracker.update(syntheticFace(geometry), aspect, t));
  }
  return out;
}

const last = (a: number[]) => a[a.length - 1]!;
const max = (a: number[]) => Math.max(...a);

describe('browEyeRatio', () => {
  it('returns the brow height in eye-corner-distance units', () => {
    expect(browEyeRatio(syntheticFace({ brow: 0.25 }), 4 / 3)).toBeCloseTo(0.25, 5);
  });

  it('does not depend on head distance, position, roll or aspect', () => {
    const ref = browEyeRatio(syntheticFace(), 4 / 3)!;
    expect(browEyeRatio(syntheticFace({ iod: 0.15, cx: 0.3, cy: 0.6 }), 4 / 3)).toBeCloseTo(ref, 5);
    expect(browEyeRatio(syntheticFace({ roll: 0.3 }), 4 / 3)).toBeCloseTo(ref, 5);
    expect(browEyeRatio(syntheticFace({ aspect: 3 / 4 }), 3 / 4)).toBeCloseTo(ref, 5);
  });

  it('returns null without a full face mesh', () => {
    expect(browEyeRatio([], 1)).toBeNull();
    expect(browEyeRatio(syntheticFace().slice(0, 100), 1)).toBeNull();
  });
});

describe('brow baseline / browRaise', () => {
  it('reports 0 during warm-up and for a neutral face', () => {
    const tracker = createBrowTracker();
    const values = run(tracker, {}, 0, 3000);
    expect(max(values)).toBe(0);
  });

  it('reports a raise of +20 % as met and drops back after relaxing', () => {
    const tracker = createBrowTracker();
    run(tracker, { brow: 0.25 }, 0, 1500);
    const raised = run(tracker, { brow: 0.3 }, 1500, 1500);
    // +20 % with fullRaise 0.25 -> 0.8, constant while held (baseline frozen).
    expect(last(raised)).toBeCloseTo(0.8, 2);
    expect(Math.min(...raised)).toBeCloseTo(0.8, 2);
    expect(evaluatePose('brows_up', { ...face({}), browRaise: last(raised) }).enter).toBe(true);
    const relaxed = run(tracker, { brow: 0.25 }, 3000, 500);
    expect(last(relaxed)).toBe(0);
  });

  it('does not trigger when the head moves closer, farther, sideways or rolls', () => {
    const tracker = createBrowTracker();
    run(tracker, { iod: 0.3 }, 0, 1500);
    const moves = [
      ...run(tracker, { iod: 0.45 }, 1500, 1000),
      ...run(tracker, { iod: 0.18, cx: 0.3 }, 2500, 1000),
      ...run(tracker, { iod: 0.3, roll: 0.25 }, 3500, 1000),
    ];
    expect(max(moves)).toBeLessThan(0.05);
  });

  it('adapts the baseline to different neutral faces', () => {
    for (const neutral of [0.18, 0.25, 0.35]) {
      const tracker = createBrowTracker();
      expect(max(run(tracker, { brow: neutral }, 0, 2000))).toBe(0);
      expect(tracker.state.baseline).toBeCloseTo(neutral, 3);
      // The same relative raise is detected on every face.
      expect(last(run(tracker, { brow: neutral * 1.2 }, 2000, 600))).toBeCloseTo(0.8, 2);
    }
  });

  it('learns a lower neutral quickly when the session started with raised brows', () => {
    const tracker = createBrowTracker();
    run(tracker, { brow: 0.3 }, 0, 1500); // brows already up when the camera starts
    run(tracker, { brow: 0.25 }, 1500, 1500); // relax
    expect(tracker.state.baseline).toBeCloseTo(0.25, 2);
    expect(last(run(tracker, { brow: 0.3 }, 3000, 500))).toBeGreaterThan(0.5);
  });

  it('drifts up only slowly with small increases (no instant re-baselining)', () => {
    const tracker = createBrowTracker();
    run(tracker, { brow: 0.25 }, 0, 1500);
    // +4 % (below freezeAbove) for 1 s: baseline follows with tau 4 s -> ~22 % of the way.
    run(tracker, { brow: 0.26 }, 1500, 1000);
    const b = tracker.state.baseline!;
    expect(b).toBeGreaterThan(0.25);
    expect(b).toBeLessThan(0.2535);
  });

  it('resets after the face is gone for longer than resetAfterMs', () => {
    let state = INITIAL_BROW_BASELINE;
    state = updateBrowBaseline(state, 0.25, 0).state;
    state = updateBrowBaseline(state, null, 1000).state;
    expect(state.baseline).toBe(0.25);
    state = updateBrowBaseline(state, null, DEFAULT_BROW_BASELINE.resetAfterMs + 1).state;
    expect(state.baseline).toBeNull();
  });

  it('tracker.reset() starts a new session', () => {
    const tracker = createBrowTracker();
    run(tracker, { brow: 0.3 }, 0, 1000);
    tracker.reset();
    expect(tracker.state).toEqual(INITIAL_BROW_BASELINE);
  });

  it('ignores frames without a face for the value', () => {
    const tracker = createBrowTracker();
    run(tracker, {}, 0, 1000);
    expect(tracker.update([], 4 / 3, 1100)).toBe(0);
  });
});

describe('brows_up rule', () => {
  const t = DEFAULT_THRESHOLDS.browRaise!;

  it('uses max(blendshape value, browRaise) with separate thresholds and hysteresis', () => {
    const neutral = face({ browInnerUp: 0.01 });
    const ev = (browRaise: number) => evaluatePose('brows_up', { ...neutral, browRaise });
    expect(ev(t.enter - 0.01)).toMatchObject({ enter: false, stay: true });
    expect(ev(t.enter)).toMatchObject({ enter: true, stay: true, value: t.enter });
    expect(ev(t.exit - 0.01)).toMatchObject({ enter: false, stay: false });
  });

  it('still accepts the blendshapes, including browOuterUp', () => {
    const b = DEFAULT_THRESHOLDS.poses.brows_up;
    expect(evaluatePose('brows_up', face({ browInnerUp: b.enter })).enter).toBe(true);
    expect(
      evaluatePose('brows_up', face({ browOuterUpLeft: b.enter, browOuterUpRight: b.enter })).enter,
    ).toBe(true);
    expect(
      evaluatePose('brows_up', face({ browInnerUp: 0.08, browOuterUpRight: 0.07 })).enter,
    ).toBe(false);
  });

  it('works without browRaise (old signals / recordings) and with configs lacking it', () => {
    const { browRaise: _omit, ...legacy } = DEFAULT_THRESHOLDS;
    expect(evaluatePose('brows_up', { ...face({}), browRaise: 0.6 }, legacy).enter).toBe(true);
    expect(evaluatePose('brows_up', face({})).enter).toBe(false);
  });

  it('mergeThresholds overrides browRaise', () => {
    const c = mergeThresholds({ browRaise: { enter: 0.7 } });
    expect(c.browRaise).toEqual({ enter: 0.7, exit: t.exit });
    expect(evaluatePose('brows_up', { ...face({}), browRaise: 0.6 }, c).enter).toBe(false);
  });
});
