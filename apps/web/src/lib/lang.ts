/**
 * Language choice: English by default, German via the toggle. The choice is kept in localStorage
 * (every access guarded: storage can be missing, blocked or full).
 */
import type { Lang } from '@grimix/shared';

export const LANG_STORAGE_KEY = 'grimix-lang';
export const DEFAULT_LANG: Lang = 'en';

export function parseLang(value: unknown): Lang | null {
  return value === 'en' || value === 'de' ? value : null;
}

export function readStoredLang(storage: Pick<Storage, 'getItem'> | null | undefined): Lang | null {
  try {
    return parseLang(storage?.getItem(LANG_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function storeLang(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  lang: Lang,
): boolean {
  try {
    if (!storage) return false;
    storage.setItem(LANG_STORAGE_KEY, lang);
    return true;
  } catch {
    return false;
  }
}

/** `window.localStorage`, or null where touching it throws (privacy modes, sandboxed frames). */
export function browserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
