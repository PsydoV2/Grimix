import { describe, expect, it } from 'vitest';
import { createSequence, currentStep, step } from '../src/index.js';
import { NEUTRAL_FACE, NO_FACE, face, feed, hand } from './helpers.js';

const SMILE = face({ mouthSmileLeft: 0.8, mouthSmileRight: 0.8 });
const WEAK_SMILE = face({ mouthSmileLeft: 0.4, mouthSmileRight: 0.4 }); // between exit and enter
const MOUTH_OPEN = face({ jawOpen: 0.8 });

describe('sequencer: hold timer', () => {
  it('completes exactly when holdMs is reached', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, SMILE, 100, 1090);
    expect(s.done).toBe(false);
    expect(s.stepProgress).toBeCloseTo(0.99);
    s = step(s, SMILE, 1100);
    expect(s.done).toBe(true);
    expect(s.completed).toEqual([{ id: 'smile', heldMs: 1000, completedAtMs: 1100 }]);
    expect(s.overallProgress).toBe(1);
  });

  it('respects a custom holdMs', () => {
    let s = createSequence(['mouth_open'], 0, { holdMs: 500 });
    s = feed(s, MOUTH_OPEN, 0, 490);
    expect(s.done).toBe(false);
    s = step(s, MOUTH_OPEN, 500);
    expect(s.completed[0]).toEqual({ id: 'mouth_open', heldMs: 500, completedAtMs: 500 });
  });

  it('works with few FPS (no reset between sparse met frames)', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, SMILE, 0, 1000, 200); // 5 FPS
    expect(s.done).toBe(true);
  });

  it('resets after a long pause without frames', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, SMILE, 0, 400);
    s = step(s, SMILE, 1200); // 800 ms without any frame
    expect(s.done).toBe(false);
    expect(s.holdStartMs).toBe(1200);
  });

  it('ignores further frames once done', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, SMILE, 0, 1000);
    const done = s;
    expect(step(done, NO_FACE, 5000)).toBe(done);
  });
});

describe('sequencer: hysteresis', () => {
  it('does not start between exit and enter', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, WEAK_SMILE, 0, 3000);
    expect(s.holdStartMs).toBeNull();
    expect(s.completed).toHaveLength(0);
  });

  it('keeps holding while between exit and enter once started', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, SMILE, 0, 200);
    s = feed(s, WEAK_SMILE, 210, 990);
    expect(s.active).toBe(true);
    s = step(s, WEAK_SMILE, 1000);
    expect(s.done).toBe(true);
  });

  it('a value below exit counts as a dropout', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, SMILE, 0, 200);
    s = feed(s, NEUTRAL_FACE, 210, 400);
    expect(s.holdStartMs).toBeNull();
    // After the reset the weak smile is not enough to start again.
    s = feed(s, WEAK_SMILE, 410, 2000);
    expect(s.holdStartMs).toBeNull();
  });
});

describe('sequencer: dropout tolerance', () => {
  it('a 149 ms dropout does not reset the timer', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, SMILE, 0, 500);
    s = step(s, NO_FACE, 510); // dropout starts
    s = step(s, NO_FACE, 659); // 149 ms into the dropout
    expect(s.holdStartMs).toBe(0);
    s = feed(s, SMILE, 660, 1000);
    expect(s.done).toBe(true);
    expect(s.completed[0]).toEqual({ id: 'smile', heldMs: 1000, completedAtMs: 1000 });
  });

  it('exactly 150 ms is still tolerated, longer resets', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, SMILE, 0, 500);
    s = step(s, NO_FACE, 510);
    s = step(s, NO_FACE, 660);
    expect(s.holdStartMs).toBe(0);
    s = step(s, NO_FACE, 661);
    expect(s.holdStartMs).toBeNull();
    expect(s.stepProgress).toBe(0);
    s = feed(s, SMILE, 670, 1600);
    expect(s.done).toBe(false);
    s = step(s, SMILE, 1670);
    expect(s.completed[0]).toEqual({ id: 'smile', heldMs: 1000, completedAtMs: 1670 });
  });

  it('a wrong pose for longer than the tolerance resets', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, SMILE, 0, 500);
    s = feed(s, MOUTH_OPEN, 510, 700);
    expect(s.holdStartMs).toBeNull();
  });

  it('progress keeps running during a tolerated dropout', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, SMILE, 0, 500);
    s = step(s, null, 600);
    expect(s.stepProgress).toBeCloseTo(0.6);
  });
});

describe('sequencer: sequences', () => {
  it('runs a 2-step sequence with relative completion times', () => {
    let s = createSequence(['smile', 'mouth_open'], 10_000);
    expect(currentStep(s)).toBe('smile');
    s = feed(s, NEUTRAL_FACE, 10_000, 10_500);
    s = feed(s, SMILE, 10_510, 11_510);
    expect(s.completed).toEqual([{ id: 'smile', heldMs: 1000, completedAtMs: 1510 }]);
    expect(currentStep(s)).toBe('mouth_open');
    expect(s.overallProgress).toBe(0.5);
    // Still smiling: does not count for the second step.
    s = feed(s, SMILE, 11_520, 12_000);
    expect(s.holdStartMs).toBeNull();
    s = feed(s, MOUTH_OPEN, 12_010, 13_010);
    expect(s.done).toBe(true);
    expect(s.completed[1]).toEqual({ id: 'mouth_open', heldMs: 1000, completedAtMs: 3010 });
    expect(currentStep(s)).toBeNull();
  });

  it('runs a 5-step speedrun sequence', () => {
    const steps = ['thumb_up', 'victory', 'open_palm', 'closed_fist', 'pointing_up'] as const;
    const gesture = {
      thumb_up: 'Thumb_Up',
      victory: 'Victory',
      open_palm: 'Open_Palm',
      closed_fist: 'Closed_Fist',
      pointing_up: 'Pointing_Up',
    } as const;
    let s = createSequence(steps, 0);
    let t = 0;
    for (const id of steps) {
      s = feed(s, hand('None', 0.9), t, t + 200);
      t += 210;
      s = feed(s, hand(gesture[id], 0.8), t, t + 1000);
      t += 1010;
    }
    expect(s.done).toBe(true);
    expect(s.completed.map((c) => c.id)).toEqual(steps);
    for (const c of s.completed) expect(c.heldMs).toBe(1000);
    expect(s.completed.map((c) => c.completedAtMs)).toEqual([1210, 2430, 3650, 4870, 6090]);
  });

  it('never accepts a wrong pose', () => {
    let s = createSequence(['blink_left', 'smile'], 0);
    const wrong = [
      face({ eyeBlinkLeft: 0.05, eyeBlinkRight: 0.9 }), // the other eye
      face({ eyeBlinkLeft: 0.9, eyeBlinkRight: 0.9 }), // both eyes
      MOUTH_OPEN,
      face({ browInnerUp: 0.9 }),
      hand('Thumb_Up', 0.99), // other model
    ];
    let t = 0;
    for (const signals of wrong) {
      s = feed(s, signals, t, t + 3000);
      t += 3010;
    }
    expect(s.completed).toHaveLength(0);
    expect(s.currentIndex).toBe(0);
  });

  it('rejects an empty sequence', () => {
    expect(() => createSequence([], 0)).toThrow();
  });
});

describe('sequencer: no-detection hint', () => {
  it('turns on after 400 ms without a face and off when one appears', () => {
    let s = createSequence(['smile'], 0);
    s = feed(s, NO_FACE, 0, 390);
    expect(s.noDetection).toBe(false);
    s = step(s, NO_FACE, 400);
    expect(s.noDetection).toBe(true);
    s = step(s, NEUTRAL_FACE, 410);
    expect(s.noDetection).toBe(false);
    s = step(s, null, 420);
    expect(s.noDetection).toBe(false);
    s = step(s, null, 810);
    expect(s.noDetection).toBe(true);
  });
});
