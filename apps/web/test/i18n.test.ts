import { describe, expect, it } from 'vitest';
import { LANG_STORAGE_KEY, parseLang, readStoredLang, storeLang } from '../src/lib/lang';
import { LEGAL } from '../src/lib/legal';
import { MESSAGES } from '../src/lib/messages';

/** Every leaf path of an object (functions count as leaves). */
function paths(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  if (Array.isArray(value))
    return [`${prefix}[${value.length}]`, ...value.flatMap((v, i) => paths(v, `${prefix}[${i}]`))];
  return Object.entries(value).flatMap(([k, v]) => paths(v, prefix ? `${prefix}.${k}` : k));
}

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || value === null) return [];
  return Object.values(value).flatMap(strings);
}

describe('messages', () => {
  it('has the same keys and list lengths in en and de', () => {
    expect(paths(MESSAGES.de)).toEqual(paths(MESSAGES.en));
  });
  it('has no empty strings', () => {
    for (const lang of ['en', 'de'] as const) {
      expect(strings(MESSAGES[lang]).filter((s) => s.trim() === '')).toEqual([]);
    }
  });
  it('uses the agreed headlines and credits', () => {
    expect(MESSAGES.en.hero.title).toBe('What captchas could look like today');
    expect(MESSAGES.de.hero.title).toBe('So könnten Captchas heute aussehen');
    expect(MESSAGES.en.footer.imprint).toBe('Imprint');
    expect(MESSAGES.de.footer.imprint).toBe('Impressum');
    expect(MESSAGES.en.demo.aiVision).toBe('AI vision');
    expect(MESSAGES.de.demo.aiVision).toBe('KI-Sicht');
  });
  it('formats the last speedrun run with and without a rank', () => {
    expect(MESSAGES.en.board.lastRun('7.4 s', 2)).toContain('rank 2');
    expect(MESSAGES.de.board.lastRun('7,4 s', null)).toContain('7,4 s');
  });
});

describe('legal pages', () => {
  it('has the same structure in en and de', () => {
    expect(paths(LEGAL.de)).toEqual(paths(LEGAL.en));
  });
});

describe('language storage', () => {
  it('parses only supported languages', () => {
    expect(parseLang('de')).toBe('de');
    expect(parseLang('fr')).toBeNull();
    expect(parseLang(null)).toBeNull();
  });
  it('reads and writes through a storage object', () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    };
    expect(readStoredLang(storage)).toBeNull();
    expect(storeLang(storage, 'de')).toBe(true);
    expect(map.get(LANG_STORAGE_KEY)).toBe('de');
    expect(readStoredLang(storage)).toBe('de');
  });
  it('survives storage that throws or is missing', () => {
    const broken = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(readStoredLang(broken)).toBeNull();
    expect(storeLang(broken, 'en')).toBe(false);
    expect(readStoredLang(null)).toBeNull();
    expect(storeLang(undefined, 'en')).toBe(false);
  });
});
