import { describe, expect, it } from 'vitest';
import {
  CHALLENGES,
  CHALLENGE_IDS,
  FACE_CHALLENGE_IDS,
  HAND_CHALLENGE_IDS,
  challengeResponseSchema,
  completeRequestSchema,
  verifyResponseSchema,
  modelForChallenge,
} from '../src/index.js';

describe('challenge catalogue', () => {
  it('has 11 poses: 5 face, 6 hand', () => {
    expect(FACE_CHALLENGE_IDS).toHaveLength(5);
    expect(HAND_CHALLENGE_IDS).toHaveLength(6);
    expect(CHALLENGE_IDS).toHaveLength(11);
  });

  it('defines every id with matching model and both languages', () => {
    for (const id of FACE_CHALLENGE_IDS) expect(modelForChallenge(id)).toBe('face');
    for (const id of HAND_CHALLENGE_IDS) expect(modelForChallenge(id)).toBe('hand');
    for (const id of CHALLENGE_IDS) {
      expect(CHALLENGES[id].id).toBe(id);
      expect(CHALLENGES[id].label.de.length).toBeGreaterThan(0);
      expect(CHALLENGES[id].label.en.length).toBeGreaterThan(0);
    }
  });
});

describe('api schemas', () => {
  it('accepts a valid challenge response', () => {
    const r = challengeResponseSchema.safeParse({
      challengeId: '3b241101-e2bb-4255-8caf-4136c566a962',
      steps: ['smile', 'brows_up'],
      holdMs: 1000,
      expiresAt: new Date().toISOString(),
    });
    expect(r.success).toBe(true);
  });

  it('rejects unknown challenge ids and too many steps', () => {
    const base = { challengeId: '3b241101-e2bb-4255-8caf-4136c566a962' };
    expect(
      completeRequestSchema.safeParse({
        ...base,
        steps: [{ id: 'wink_wink', heldMs: 1000, completedAtMs: 2000 }],
      }).success,
    ).toBe(false);
    expect(
      completeRequestSchema.safeParse({
        ...base,
        steps: [
          { id: 'smile', heldMs: 1000, completedAtMs: 1000 },
          { id: 'brows_up', heldMs: 1000, completedAtMs: 2000 },
          { id: 'mouth_open', heldMs: 1000, completedAtMs: 3000 },
        ],
      }).success,
    ).toBe(false);
  });

  it('parses both verify response variants', () => {
    expect(
      verifyResponseSchema.safeParse({
        success: true,
        steps: ['thumb_up'],
        solvedAt: new Date().toISOString(),
      }).success,
    ).toBe(true);
    expect(verifyResponseSchema.safeParse({ success: false, reason: 'used' }).success).toBe(true);
    expect(verifyResponseSchema.safeParse({ success: false, reason: 'nope' }).success).toBe(false);
  });
});
