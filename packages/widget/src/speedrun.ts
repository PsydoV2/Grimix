/**
 * Speedrun mode helpers: random poses, local top-10 leaderboard (localStorage only, every
 * access guarded – storage can be missing, blocked or full) and the share text.
 */
import {
  FACE_CHALLENGE_IDS,
  HAND_CHALLENGE_IDS,
  type ChallengeId,
  type ChallengeModel,
} from '@grimix/shared';

export const SPEEDRUN_STEPS = 5;
export const LEADERBOARD_SIZE = 10;
export const LEADERBOARD_KEY = 'grimix-speedrun-v1';

export interface SpeedrunEntry {
  /** Total time in ms. */
  timeMs: number;
  model: ChallengeModel;
  /** ISO date of the run. */
  at: string;
}

/**
 * Picks `count` poses from ONE random model (only one model is loaded per run).
 * Consecutive poses are always different; with 5 face poses that is a shuffle.
 */
export function pickSpeedrunSteps(
  count = SPEEDRUN_STEPS,
  random: () => number = Math.random,
): ChallengeId[] {
  const model: ChallengeModel = random() < 0.5 ? 'face' : 'hand';
  const pool: readonly ChallengeId[] = model === 'face' ? FACE_CHALLENGE_IDS : HAND_CHALLENGE_IDS;
  const steps: ChallengeId[] = [];
  let bag: ChallengeId[] = [];
  while (steps.length < count) {
    if (bag.length === 0) bag = [...pool];
    const candidates = bag.filter((id) => id !== steps.at(-1));
    const choice = candidates[Math.floor(random() * candidates.length)] ?? candidates[0];
    if (!choice) break;
    steps.push(choice);
    bag.splice(bag.indexOf(choice), 1);
  }
  return steps;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Accessing localStorage throws in some privacy modes / sandboxed iframes.
    return null;
  }
}

function isEntry(value: unknown): value is SpeedrunEntry {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.timeMs === 'number' &&
    Number.isFinite(e.timeMs) &&
    e.timeMs > 0 &&
    (e.model === 'face' || e.model === 'hand') &&
    typeof e.at === 'string'
  );
}

/** The stored top 10, fastest first. Returns `[]` when storage is unavailable or corrupt. */
export function readLeaderboard(): SpeedrunEntry[] {
  try {
    const raw = storage()?.getItem(LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isEntry)
      .sort((a, b) => a.timeMs - b.timeMs)
      .slice(0, LEADERBOARD_SIZE);
  } catch {
    return [];
  }
}

/**
 * Inserts a run and stores the top 10. Returns the 1-based rank of the new entry
 * (null if it did not make the top 10) and the updated list – even if saving failed.
 */
export function addToLeaderboard(entry: SpeedrunEntry): {
  rank: number | null;
  entries: SpeedrunEntry[];
  saved: boolean;
} {
  const entries = [...readLeaderboard(), entry]
    .sort((a, b) => a.timeMs - b.timeMs)
    .slice(0, LEADERBOARD_SIZE);
  const index = entries.indexOf(entry);
  let saved = false;
  try {
    const s = storage();
    if (s) {
      s.setItem(LEADERBOARD_KEY, JSON.stringify(entries));
      saved = true;
    }
  } catch {
    saved = false;
  }
  return { rank: index === -1 ? null : index + 1, entries, saved };
}

/** Copies text to the clipboard: async Clipboard API, falling back to `execCommand('copy')`. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    // Deprecated but the only fallback without the async Clipboard API.
    const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
