import { describe, expect, it } from 'vitest';
import { FACE_CHALLENGE_IDS, HAND_CHALLENGE_IDS, modelForChallenge } from '@grimix/shared';
import { pickSteps } from '../src/challenge.js';

describe('pickSteps', () => {
  const samples = Array.from({ length: 2000 }, () => pickSteps());

  it('always returns 1 or 2 steps', () => {
    for (const steps of samples) {
      expect(steps.length).toBeGreaterThanOrEqual(1);
      expect(steps.length).toBeLessThanOrEqual(2);
    }
  });

  it('never mixes models', () => {
    for (const steps of samples) {
      expect(new Set(steps.map(modelForChallenge)).size).toBe(1);
    }
  });

  it('never repeats a pose', () => {
    for (const steps of samples) {
      expect(new Set(steps).size).toBe(steps.length);
    }
  });

  it('covers both models, both lengths and every pose', () => {
    expect(new Set(samples.map((s) => s.length))).toEqual(new Set([1, 2]));
    expect(new Set(samples.map((s) => modelForChallenge(s[0]!)))).toEqual(
      new Set(['face', 'hand']),
    );
    expect(new Set(samples.flat())).toEqual(
      new Set([...FACE_CHALLENGE_IDS, ...HAND_CHALLENGE_IDS]),
    );
  });

  it('uses the injected random source', () => {
    // model 0 (face), count 1 + 1 = 2, then swap indices 0<->0+4 and 1<->1+0.
    const values = [0, 1, 4, 0];
    const steps = pickSteps(() => values.shift() ?? 0);
    expect(steps).toEqual(['mouth_open', 'blink_left']);
  });
});
