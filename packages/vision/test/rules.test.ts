import { describe, expect, it } from 'vitest';
import {
  DEFAULT_THRESHOLDS,
  evaluatePose,
  eyeBlink,
  mergeThresholds,
  metPoses,
} from '../src/index.js';
import { NEUTRAL_FACE, NO_FACE, face, hand } from './helpers.js';

describe('rules', () => {
  it('has thresholds for all 11 poses with exit below enter', () => {
    const poses = Object.entries(DEFAULT_THRESHOLDS.poses);
    expect(poses).toHaveLength(11);
    for (const [, t] of poses) expect(t.exit).toBeLessThan(t.enter);
    expect(DEFAULT_THRESHOLDS.poses.smile).toEqual({ enter: 0.5, exit: 0.35 });
    expect(DEFAULT_THRESHOLDS.poses.thumb_up).toEqual({ enter: 0.6, exit: 0.45 });
  });

  it('smile needs both corners', () => {
    expect(evaluatePose('smile', face({ mouthSmileLeft: 0.8, mouthSmileRight: 0.8 })).enter).toBe(
      true,
    );
    expect(evaluatePose('smile', face({ mouthSmileLeft: 0.8, mouthSmileRight: 0.2 })).enter).toBe(
      false,
    );
  });

  it('applies enter and exit thresholds (hysteresis inputs)', () => {
    const between = evaluatePose('mouth_open', face({ jawOpen: 0.4 }));
    expect(between).toEqual({ value: 0.4, enter: false, stay: true });
    const below = evaluatePose('mouth_open', face({ jawOpen: 0.3 }));
    expect(below.stay).toBe(false);
    expect(evaluatePose('brows_up', face({ browInnerUp: 0.5 })).enter).toBe(true);
  });

  it('blink_left needs the left eye closed and the right eye open', () => {
    expect(evaluatePose('blink_left', face({ eyeBlinkLeft: 0.7, eyeBlinkRight: 0.1 })).enter).toBe(
      true,
    );
    // Both eyes closed is a normal blink, not a wink.
    expect(evaluatePose('blink_left', face({ eyeBlinkLeft: 0.7, eyeBlinkRight: 0.7 })).enter).toBe(
      false,
    );
    // While holding, the other eye may squint a bit more (0.3 -> 0.45).
    const squint = evaluatePose('blink_left', face({ eyeBlinkLeft: 0.4, eyeBlinkRight: 0.4 }));
    expect(squint).toMatchObject({ enter: false, stay: true });
  });

  it('maps left/right from the person’s perspective, switchable via mirrorBlendshapeSides', () => {
    const leftWink = face({ eyeBlinkLeft: 0.8, eyeBlinkRight: 0.05 });
    expect(eyeBlink(leftWink, 'left')).toBe(0.8);
    expect(evaluatePose('blink_left', leftWink).enter).toBe(true);
    expect(evaluatePose('blink_right', leftWink).enter).toBe(false);

    const mirrored = mergeThresholds({ mirrorBlendshapeSides: true });
    expect(eyeBlink(leftWink, 'left', mirrored)).toBe(0.05);
    expect(evaluatePose('blink_left', leftWink, mirrored).enter).toBe(false);
    expect(evaluatePose('blink_right', leftWink, mirrored).enter).toBe(true);
    // Defaults stay untouched.
    expect(DEFAULT_THRESHOLDS.mirrorBlendshapeSides).toBe(false);
  });

  it('gestures need the right category to win with enough score', () => {
    expect(evaluatePose('thumb_up', hand('Thumb_Up', 0.7)).enter).toBe(true);
    expect(evaluatePose('thumb_up', hand('Thumb_Up', 0.55))).toMatchObject({
      enter: false,
      stay: true,
    });
    expect(evaluatePose('victory', hand('Thumb_Up', 0.9)).enter).toBe(false);
    expect(evaluatePose('i_love_you', hand('ILoveYou', 0.9)).enter).toBe(true);
    expect(evaluatePose('pointing_up', hand('Pointing_Up', 0.9)).enter).toBe(true);
    expect(evaluatePose('open_palm', hand('Open_Palm', 0.9)).enter).toBe(true);
    expect(evaluatePose('closed_fist', hand('Closed_Fist', 0.9)).enter).toBe(true);
  });

  it('a gesture that does not win the frame never counts', () => {
    const signals = {
      ...hand('Victory', 0.62),
      gestures: { Victory: 0.62, Thumb_Up: 0.7 },
      topGesture: { name: 'Thumb_Up', score: 0.7 },
    };
    expect(evaluatePose('victory', signals)).toMatchObject({ enter: false, stay: false });
  });

  it('never matches without detection or with signals of the other model', () => {
    expect(evaluatePose('smile', NO_FACE).enter).toBe(false);
    expect(evaluatePose('smile', null).enter).toBe(false);
    expect(evaluatePose('thumb_up', face({ jawOpen: 1 })).enter).toBe(false);
    expect(evaluatePose('mouth_open', hand('Thumb_Up', 1)).enter).toBe(false);
  });

  it('metPoses lists exactly the poses that are met', () => {
    expect(metPoses(NEUTRAL_FACE)).toEqual([]);
    expect(metPoses(face({ jawOpen: 0.9, browInnerUp: 0.7 }))).toEqual(['brows_up', 'mouth_open']);
    expect(metPoses(hand('Victory', 0.9))).toEqual(['victory']);
  });

  it('mergeThresholds overrides single values', () => {
    const t = mergeThresholds({ poses: { smile: { enter: 0.6 } } });
    expect(t.poses.smile).toEqual({ enter: 0.6, exit: 0.35 });
    expect(DEFAULT_THRESHOLDS.poses.smile.enter).toBe(0.5);
  });
});
