/**
 * Challenge catalogue: the single source of truth for which poses exist,
 * which model detects them, and how they are presented to the user.
 */

export const FACE_CHALLENGE_IDS = [
  'smile',
  'blink_left',
  'blink_right',
  'brows_up',
  'mouth_open',
] as const;

export const HAND_CHALLENGE_IDS = [
  'thumb_up',
  'victory',
  'open_palm',
  'closed_fist',
  'i_love_you',
  'pointing_up',
] as const;

export type FaceChallengeId = (typeof FACE_CHALLENGE_IDS)[number];
export type HandChallengeId = (typeof HAND_CHALLENGE_IDS)[number];
export type ChallengeId = FaceChallengeId | HandChallengeId;

export const CHALLENGE_IDS: readonly ChallengeId[] = [...FACE_CHALLENGE_IDS, ...HAND_CHALLENGE_IDS];

/** Which MediaPipe task is needed to detect a challenge. */
export type ChallengeModel = 'face' | 'hand';

export type Lang = 'de' | 'en';
export const SUPPORTED_LANGS: readonly Lang[] = ['de', 'en'];

export interface ChallengeDefinition {
  id: ChallengeId;
  model: ChallengeModel;
  /** Emoji hint shown next to the instruction. */
  emoji: string;
  label: Record<Lang, string>;
}

export const CHALLENGES: Readonly<Record<ChallengeId, ChallengeDefinition>> = {
  smile: {
    id: 'smile',
    model: 'face',
    emoji: '😁',
    label: { de: 'Lächle breit', en: 'Give us a big smile' },
  },
  blink_left: {
    id: 'blink_left',
    model: 'face',
    emoji: '😉',
    label: { de: 'Schließe dein linkes Auge', en: 'Close your left eye' },
  },
  blink_right: {
    id: 'blink_right',
    model: 'face',
    emoji: '😉',
    label: { de: 'Schließe dein rechtes Auge', en: 'Close your right eye' },
  },
  brows_up: {
    id: 'brows_up',
    model: 'face',
    emoji: '🤨',
    label: { de: 'Zieh die Augenbrauen hoch', en: 'Raise your eyebrows' },
  },
  mouth_open: {
    id: 'mouth_open',
    model: 'face',
    emoji: '😮',
    label: { de: 'Mund weit auf', en: 'Open your mouth wide' },
  },
  thumb_up: {
    id: 'thumb_up',
    model: 'hand',
    emoji: '👍',
    label: { de: 'Daumen hoch', en: 'Thumbs up' },
  },
  victory: {
    id: 'victory',
    model: 'hand',
    emoji: '✌️',
    label: { de: 'Zeig ein Peace-Zeichen', en: 'Show a peace sign' },
  },
  open_palm: {
    id: 'open_palm',
    model: 'hand',
    emoji: '🖐️',
    label: { de: 'Zeig deine offene Hand', en: 'Show your open palm' },
  },
  closed_fist: {
    id: 'closed_fist',
    model: 'hand',
    emoji: '✊',
    label: { de: 'Mach eine Faust', en: 'Make a fist' },
  },
  i_love_you: {
    id: 'i_love_you',
    model: 'hand',
    emoji: '🤟',
    label: { de: 'Rock on! (I-Love-You-Zeichen)', en: 'Rock on! (I-love-you sign)' },
  },
  pointing_up: {
    id: 'pointing_up',
    model: 'hand',
    emoji: '☝️',
    label: { de: 'Zeig mit dem Finger nach oben', en: 'Point a finger up' },
  },
};

export function isFaceChallenge(id: ChallengeId): id is FaceChallengeId {
  return (FACE_CHALLENGE_IDS as readonly string[]).includes(id);
}

export function isHandChallenge(id: ChallengeId): id is HandChallengeId {
  return (HAND_CHALLENGE_IDS as readonly string[]).includes(id);
}

export function modelForChallenge(id: ChallengeId): ChallengeModel {
  return CHALLENGES[id].model;
}

/** Default hold duration per step in milliseconds. */
export const DEFAULT_HOLD_MS = 1000;
/** Server default for MIN_SOLVE_MS: faster solves are rejected with 422 too_fast. */
export const DEFAULT_MIN_SOLVE_MS = 1500;
/** A challenge has 1 or 2 steps; speedrun mode uses 5 locally. */
export const MIN_STEPS = 1;
export const MAX_STEPS = 2;
