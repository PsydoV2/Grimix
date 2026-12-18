import { randomInt } from 'node:crypto';
import {
  FACE_CHALLENGE_IDS,
  HAND_CHALLENGE_IDS,
  MAX_STEPS,
  MIN_STEPS,
  type ChallengeId,
} from '@grimix/shared';

/** Returns a random integer in `[0, maxExclusive)`. */
export type RandomInt = (maxExclusive: number) => number;

const cryptoRandomInt: RandomInt = (maxExclusive) => randomInt(maxExclusive);

const MODELS: readonly (readonly ChallengeId[])[] = [FACE_CHALLENGE_IDS, HAND_CHALLENGE_IDS];

/**
 * Picks 1–2 distinct poses from exactly one model (face or hand), so the client only
 * ever has to load a single MediaPipe model per challenge.
 */
export function pickSteps(random: RandomInt = cryptoRandomInt): ChallengeId[] {
  const pool = [...(MODELS[random(MODELS.length)] ?? FACE_CHALLENGE_IDS)];
  const count = MIN_STEPS + random(MAX_STEPS - MIN_STEPS + 1);
  // Partial Fisher–Yates: the first `count` slots become a uniform sample without repeats.
  for (let i = 0; i < count; i++) {
    const j = i + random(pool.length - i);
    const a = pool[i];
    const b = pool[j];
    if (a === undefined || b === undefined) throw new Error('unreachable: index out of range');
    pool[i] = b;
    pool[j] = a;
  }
  return pool.slice(0, count);
}
