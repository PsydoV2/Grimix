import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CHALLENGE_IDS,
  CHALLENGES,
  challengeResponseSchema,
  completeResponseSchema,
  type ChallengeId,
} from '@grimix/shared';
import { evaluatePose } from '@grimix/vision';
import {
  ApiClient,
  ApiRequestError,
  endpointUrl,
  parseChallengeResponse,
  parseCompleteResponse,
} from '../src/api.js';
import { MESSAGES, pick, poseLabel, resolveLang } from '../src/i18n.js';
import { MOCK_KEY_MAP, createMockDriver, synthesizeSignals } from '../src/mock-driver.js';
import {
  LEADERBOARD_KEY,
  addToLeaderboard,
  copyText,
  pickSpeedrunSteps,
  readLeaderboard,
} from '../src/speedrun.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('i18n', () => {
  it('uses the lang attribute when supported', () => {
    expect(resolveLang('de', ['en-US'])).toBe('de');
    expect(resolveLang('en', ['de-DE'])).toBe('en');
    expect(resolveLang('DE-at', [])).toBe('de');
  });

  it('defaults to the browser language, else English', () => {
    expect(resolveLang(null, ['de-AT', 'en'])).toBe('de');
    expect(resolveLang(null, ['fr-FR', 'en-GB'])).toBe('en');
    expect(resolveLang(null, ['fr-FR'])).toBe('en');
    expect(resolveLang('fr', ['de'])).toBe('de');
    expect(resolveLang(null, [])).toBe('en');
  });

  it('has the same keys in de and en and non-empty variants', () => {
    expect(Object.keys(MESSAGES.de).sort()).toEqual(Object.keys(MESSAGES.en).sort());
    for (const lang of ['de', 'en'] as const) {
      for (const [key, value] of Object.entries(MESSAGES[lang])) {
        if (Array.isArray(value)) expect(value.length, key).toBeGreaterThan(1);
        else if (typeof value === 'string') expect(value.length, key).toBeGreaterThan(0);
      }
    }
  });

  it('contains the concept texts', () => {
    expect(MESSAGES.de.failed).toContain('Hmm, das sah eher nach Montagmorgen aus. Nochmal?');
    expect(MESSAGES.de.success).toContain(
      'Eindeutig ein Mensch. Oder ein sehr talentierter Roboter.',
    );
    expect(MESSAGES.de.noDetection).toBe('Ich sehe dich nicht. Mehr Licht oder näher ran?');
    expect(MESSAGES.de.shareText(MESSAGES.de.seconds(7400))).toBe(
      'Grimix-Speedrun: 7,4 s. Schaffst du das?',
    );
    expect(MESSAGES.en.seconds(7400)).toBe('7.4');
  });

  it('takes pose labels from the shared catalogue', () => {
    expect(poseLabel('smile', 'de')).toBe(CHALLENGES.smile.label.de);
    expect(poseLabel('victory', 'en')).toBe(CHALLENGES.victory.label.en);
  });

  it('pick() returns one of the variants', () => {
    expect(pick(['a', 'b', 'c'], () => 0.99)).toBe('c');
    expect(pick(['a', 'b', 'c'], () => 0)).toBe('a');
  });

  it('the widget follows the lang attribute and the browser language', async () => {
    await import('../src/index.js');
    const el = document.createElement('grimix-captcha');
    el.setAttribute('lang', 'de');
    document.body.append(el);
    const start = el.shadowRoot!.querySelector('button.start')!;
    expect(start.textContent).toBe('Starten');
    el.setAttribute('lang', 'en');
    expect(start.textContent).toBe('Start');
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-CH']);
    el.removeAttribute('lang');
    expect(el.uiLang).toBe('de');
    expect(start.textContent).toBe('Starten');
    el.remove();
  });
});

describe('API response validators agree with the shared zod schemas', () => {
  const valid = {
    challengeId: '3f1c3a5e-8b7d-4c2a-9f10-1234567890ab',
    steps: ['smile', 'mouth_open'],
    holdMs: 1000,
    expiresAt: '2026-12-18T12:00:00.000Z',
  };
  const challengeSamples: unknown[] = [
    valid,
    { ...valid, steps: ['thumb_up'] },
    { ...valid, steps: [] },
    { ...valid, steps: ['smile', 'victory', 'open_palm'] },
    { ...valid, steps: ['nope'] },
    { ...valid, challengeId: 'not-a-uuid' },
    { ...valid, holdMs: 0 },
    { ...valid, holdMs: 10.5 },
    { ...valid, holdMs: '1000' },
    { ...valid, expiresAt: 'tomorrow' },
    { ...valid, expiresAt: undefined },
    null,
    [],
    'x',
  ];

  it.each(challengeSamples.map((s, i) => [i, s]))('challenge sample %i', (_i, sample) => {
    expect(parseChallengeResponse(sample) !== null).toBe(
      challengeResponseSchema.safeParse(sample).success,
    );
  });

  const completeSamples: unknown[] = [
    { token: 'abc', expiresAt: '2026-12-18T12:00:00Z' },
    { token: '', expiresAt: '2026-12-18T12:00:00Z' },
    { token: 'abc' },
    { token: 1, expiresAt: '2026-12-18T12:00:00Z' },
    {},
  ];
  it.each(completeSamples.map((s, i) => [i, s]))('complete sample %i', (_i, sample) => {
    expect(parseCompleteResponse(sample) !== null).toBe(
      completeResponseSchema.safeParse(sample).success,
    );
  });

  it('joins api-url and endpoint', () => {
    expect(endpointUrl('https://x.test/api', '/challenge')).toBe('https://x.test/api/challenge');
    expect(endpointUrl('https://x.test/api/', '/complete')).toBe('https://x.test/api/complete');
  });

  it('maps error responses to ApiRequestError and reports the request', async () => {
    const onRequest = vi.fn();
    const client = new ApiClient({
      apiUrl: 'https://x.test/api',
      onRequest,
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: { code: 'rate_limited', message: 'slow down' } }), {
          status: 429,
        }),
    });
    await expect(client.challenge()).rejects.toMatchObject({
      name: 'ApiRequestError',
      status: 429,
      code: 'rate_limited',
    });
    expect(onRequest).toHaveBeenCalledWith({
      endpoint: '/challenge',
      requestBytes: 2,
      responseBytes: expect.any(Number),
      status: 429,
    });
  });

  it('rejects invalid success bodies', async () => {
    const client = new ApiClient({
      apiUrl: 'https://x.test/api',
      fetchImpl: async () => new Response('{"hello":1}', { status: 201 }),
    });
    const error = await client.challenge().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect((error as ApiRequestError).code).toBe('invalid_response');
  });
});

describe('mock driver', () => {
  it('maps keys 1-9, 0, - to the 11 poses in catalogue order', () => {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-'];
    expect(keys.map((k) => MOCK_KEY_MAP[k])).toEqual([...CHALLENGE_IDS]);
    expect(MOCK_KEY_MAP['1']).toBe('smile');
    expect(MOCK_KEY_MAP['-']).toBe('pointing_up');
  });

  it.each(CHALLENGE_IDS.map((id) => [id]))(
    'synthesised %s signals satisfy exactly that pose',
    (id) => {
      const model = CHALLENGES[id].model;
      const signals = synthesizeSignals(model, [id]);
      expect(evaluatePose(id, signals).enter).toBe(true);
      const others = CHALLENGE_IDS.filter(
        (o) => o !== id && CHALLENGES[o].model === model,
      ) as ChallengeId[];
      for (const other of others) expect(evaluatePose(other, signals).enter, other).toBe(false);
    },
  );

  it('neutral and absent signals satisfy nothing', () => {
    for (const id of CHALLENGE_IDS) {
      const model = CHALLENGES[id].model;
      expect(evaluatePose(id, synthesizeSignals(model, [])).enter).toBe(false);
      expect(evaluatePose(id, synthesizeSignals(model, [id], false)).enter).toBe(false);
    }
  });

  it('reacts to keys on the document but not while typing in inputs', () => {
    const mock = createMockDriver({ autoRun: false });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    expect([...mock.pressed]).toEqual(['smile']);
    document.dispatchEvent(new KeyboardEvent('keyup', { key: '1' }));
    expect([...mock.pressed]).toEqual([]);

    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true }));
    expect([...mock.pressed]).toEqual([]);
    input.remove();
    mock.dispose();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
    expect([...mock.pressed]).toEqual([]);
  });

  it('Space holds the current target pose', async () => {
    const mock = createMockDriver({ autoRun: false, keyboard: false });
    const session = await mock.load({
      model: 'face',
      assetsBase: '/',
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });
    const frames: unknown[] = [];
    session.start((f) => frames.push(f.signals));
    mock.setTarget('mouth_open');
    mock.press('current');
    await mock.advance(33);
    expect(evaluatePose('mouth_open', frames[0] as never).enter).toBe(true);
    mock.unpress();
    await mock.advance(33);
    expect(evaluatePose('mouth_open', frames[1] as never).enter).toBe(false);
    session.close();
    mock.dispose();
  });
});

describe('speedrun helpers', () => {
  it('picks 5 poses from one model without immediate repeats', () => {
    for (let i = 0; i < 50; i++) {
      const steps = pickSpeedrunSteps();
      expect(steps).toHaveLength(5);
      const models = new Set(steps.map((s) => CHALLENGES[s].model));
      expect(models.size).toBe(1);
      for (let j = 1; j < steps.length; j++) expect(steps[j]).not.toBe(steps[j - 1]);
    }
  });

  it('keeps the top 10, fastest first', () => {
    for (let i = 0; i < 12; i++) {
      addToLeaderboard({ timeMs: 10_000 - i * 100, model: 'face', at: `2026-12-18T00:00:${i}` });
    }
    const board = readLeaderboard();
    expect(board).toHaveLength(10);
    expect(board[0]!.timeMs).toBe(8900);
    expect(board.map((e) => e.timeMs)).toEqual(
      [...board.map((e) => e.timeMs)].sort((a, b) => a - b),
    );
    expect(addToLeaderboard({ timeMs: 1, model: 'hand', at: 'x' }).rank).toBe(1);
    expect(addToLeaderboard({ timeMs: 99_999, model: 'hand', at: 'y' }).rank).toBeNull();
  });

  it('survives a failing localStorage', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    expect(readLeaderboard()).toEqual([]);
    const result = addToLeaderboard({ timeMs: 5000, model: 'face', at: 'now' });
    expect(result).toMatchObject({ rank: 1, saved: false });
  });

  it('survives a missing localStorage and corrupt data', () => {
    localStorage.setItem(LEADERBOARD_KEY, '{not json');
    expect(readLeaderboard()).toEqual([]);
    localStorage.setItem(
      LEADERBOARD_KEY,
      JSON.stringify([{ timeMs: 'x' }, { timeMs: 3000, model: 'hand', at: 'a' }]),
    );
    expect(readLeaderboard()).toEqual([{ timeMs: 3000, model: 'hand', at: 'a' }]);
    vi.stubGlobal('localStorage', undefined);
    expect(readLeaderboard()).toEqual([]);
    expect(addToLeaderboard({ timeMs: 1, model: 'face', at: 'b' }).saved).toBe(false);
  });

  it('copies the share text with the Clipboard API or the fallback', async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    expect(await copyText('hello')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');

    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined });
    const exec = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true });
    expect(await copyText('hello')).toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
  });
});
