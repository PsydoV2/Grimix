import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHALLENGE_IDS,
  type GrimixErrorDetail,
  type GrimixFallbackDetail,
  type GrimixRequestDetail,
  type GrimixStatsDetail,
  type GrimixVerifiedDetail,
  type WidgetState,
} from '@grimix/shared';
import { createMockDriver, type MockDriver } from '../src/mock-driver.js';
import {
  button,
  createTestServer,
  driveUntil,
  mount,
  shadow,
  waitForState,
  type TestServer,
} from './helpers.js';

let server: TestServer;
let mock: MockDriver;

function setup(env: Record<string, string> = {}): void {
  server = createTestServer(env);
  vi.stubGlobal('fetch', server.fetch);
  mock = createMockDriver({ autoRun: false, keyboard: false });
}

beforeEach(() => setup());

afterEach(async () => {
  document.body.innerHTML = '';
  mock.dispose();
  vi.unstubAllGlobals();
  await server.close();
});

describe('<grimix-captcha> with the mock driver against the real server', () => {
  it('walks through all states and ends with a verifiable token', async () => {
    const { el, of } = mount({}, mock);
    expect(el.state).toBe('idle');
    button(el, 'start').click();
    await waitForState(el, 'instruction');
    expect(server.paths()).toEqual(['/api/challenge']);

    mock.press('current');
    await driveUntil(el, (ms) => mock.advance(ms), ['success', 'error']);
    expect(el.state).toBe('success');

    const states = of<{ state: WidgetState }>('grimix-state').map((d) => d.state);
    expect(states.slice(0, 3)).toEqual(['requesting-camera', 'loading-model', 'instruction']);
    expect(states).toContain('holding');
    expect(states.slice(-2)).toEqual(['verifying', 'success']);

    const [verified] = of<GrimixVerifiedDetail>('grimix-verified');
    expect(verified).toBeDefined();
    expect(typeof verified!.token).toBe('string');
    expect(verified!.steps.length).toBeGreaterThanOrEqual(1);
    expect(verified!.steps.every((s) => CHALLENGE_IDS.includes(s))).toBe(true);
    expect(verified!.durationMs).toBeGreaterThanOrEqual(1000);
    expect(el.token).toBe(verified!.token);

    const result = await server.verify(verified!.token);
    expect(result.success).toBe(true);
    expect(result.steps).toEqual(verified!.steps);
  });

  it('shows "step-done" between two steps of a 2-step hand challenge', async () => {
    await server.close();
    server = createTestServer({}, (max) => max - 1); // hand model, 2 steps
    vi.stubGlobal('fetch', server.fetch);
    const { el, of } = mount({}, mock);
    el.start();
    await waitForState(el, 'instruction');
    mock.press('current');
    await driveUntil(el, (ms) => mock.advance(ms), ['success']);
    const verified = of<GrimixVerifiedDetail>('grimix-verified')[0]!;
    expect(verified.steps).toHaveLength(2);
    expect(verified.durationMs).toBeGreaterThanOrEqual(2000);
    const states = of<{ state: WidgetState }>('grimix-state').map((d) => d.state);
    expect(states).toContain('step-done');
  });

  it('fires grimix-request for each API call with byte counts and status', async () => {
    const { el, of } = mount({}, mock);
    el.start();
    await waitForState(el, 'instruction');
    mock.press('current');
    await driveUntil(el, (ms) => mock.advance(ms), ['success']);
    const requests = of<GrimixRequestDetail>('grimix-request');
    expect(requests.map((r) => [r.endpoint, r.status])).toEqual([
      ['/challenge', 201],
      ['/complete', 200],
    ]);
    for (const r of requests) {
      expect(r.requestBytes).toBeGreaterThan(0);
      expect(r.responseBytes).toBeGreaterThan(0);
    }
    // The /complete body only carries ids, hold times and stats – no images or landmarks.
    const body = JSON.parse(String(server.fetch.mock.calls[1]![1]!.body)) as Record<
      string,
      unknown
    >;
    expect(Object.keys(body).sort()).toEqual(['challengeId', 'clientStats', 'steps']);
    expect(Object.keys((body.clientStats ?? {}) as object).sort()).toEqual([
      'delegate',
      'fps',
      'inferenceMs',
    ]);
  });

  it('fires grimix-stats with the contract shape, at most 4 times per second', async () => {
    const { el, of } = mount({}, mock);
    el.start();
    await waitForState(el, 'instruction');
    await mock.advance(2000); // ~60 frames, no pose held
    const stats = of<GrimixStatsDetail>('grimix-stats');
    expect(stats.length).toBeGreaterThanOrEqual(6);
    expect(stats.length).toBeLessThanOrEqual(9);
    const last = stats.at(-1)!;
    expect(last).toEqual({
      model: expect.stringMatching(/^(face|hand)$/),
      fps: expect.any(Number),
      inferenceMs: expect.any(Number),
      delegate: 'CPU',
      modelBytes: 0,
      videoBytesSent: 0,
    });
    expect(last.fps).toBeGreaterThan(25);
  });

  it('all events bubble and are composed', async () => {
    const { el, events } = mount({}, mock);
    el.start();
    await waitForState(el, 'instruction');
    mock.press('current');
    await driveUntil(el, (ms) => mock.advance(ms), ['success']);
    expect(events.length).toBeGreaterThan(5);
    expect(events.every((e) => e.bubbles && e.composed)).toBe(true);
  });

  it('shows "I can\'t see you" when nobody is in view', async () => {
    const { el } = mount({ lang: 'de' }, mock);
    el.start();
    await waitForState(el, 'instruction');
    mock.setPresent(false);
    await mock.advance(600);
    const hint = shadow(el).querySelector('.hint') as HTMLElement;
    expect(hint.hidden).toBe(false);
    expect(hint.textContent).toBe(
      'Kein Gesicht und keine Hand erkannt. Mehr Licht oder näher ran.',
    );
    mock.setPresent(true);
    await mock.advance(100);
    expect(hint.hidden).toBe(true);
  });

  it('renews an expired challenge automatically (server says 404 expired)', async () => {
    const { el, of } = mount({}, mock);
    el.start();
    await waitForState(el, 'instruction');
    server.clock.advance(10 * 60_000); // challenge expired on the server
    mock.press('current');
    await driveUntil(el, (ms) => mock.advance(ms), ['success', 'error']);
    expect(el.state).toBe('success');
    expect(server.paths()).toEqual([
      '/api/challenge',
      '/api/complete',
      '/api/challenge',
      '/api/complete',
    ]);
    expect(of<GrimixRequestDetail>('grimix-request')[1]!.status).toBe(404);
    expect(of('grimix-error')).toEqual([]);
  });

  it('on 422 shows a playful failure and retries with a new challenge', async () => {
    await server.close();
    setup({ MIN_SOLVE_MS: '600000' });
    const { el, of } = mount({ lang: 'de' }, mock);
    el.start();
    await waitForState(el, 'instruction');
    mock.press('current');
    await driveUntil(el, (ms) => mock.advance(ms), ['error', 'success']);
    expect(el.state).toBe('error');
    expect(of<GrimixErrorDetail>('grimix-error')).toEqual([
      { code: 'too_fast', message: expect.any(String) },
    ]);
    const message = shadow(el).querySelector('.message')!.textContent ?? '';
    expect(message.length).toBeGreaterThan(5);
    const retry = button(el, 'start');
    expect(retry.hidden).toBe(false);
    expect(retry.textContent).toBe('Nochmal versuchen');

    retry.click();
    await waitForState(el, 'instruction');
    expect(server.paths().filter((p) => p === '/api/challenge')).toHaveLength(2);
  });

  it('reports a network error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    const { el, of } = mount({}, mock);
    await el.start();
    expect(el.state).toBe('error');
    expect(of<GrimixErrorDetail>('grimix-error')[0]?.code).toBe('network');
    expect(of<GrimixRequestDetail>('grimix-request')[0]).toEqual({
      endpoint: '/challenge',
      requestBytes: 2,
      responseBytes: 0,
      status: 0,
    });
  });

  it('errors without api-url', async () => {
    const { el, of } = mount({}, mock);
    el.removeAttribute('api-url');
    await el.start();
    expect(el.state).toBe('error');
    expect(of<GrimixErrorDetail>('grimix-error')[0]?.code).toBe('config');
  });

  it('"Use alternative" fires grimix-fallback user-choice from any state', async () => {
    const { el, of } = mount({}, mock);
    expect(button(el, 'alt').hidden).toBe(false);
    el.start();
    await waitForState(el, 'instruction');
    expect(button(el, 'alt').hidden).toBe(false);
    button(el, 'alt').click();
    expect(el.state).toBe('fallback');
    expect(of<GrimixFallbackDetail>('grimix-fallback')).toEqual([{ reason: 'user-choice' }]);
  });

  it('useAlternative() is public and behaves like the button', async () => {
    const { el, of } = mount({}, mock);
    el.start();
    await waitForState(el, 'instruction');
    el.useAlternative();
    expect(el.state).toBe('fallback');
    expect(of<GrimixFallbackDetail>('grimix-fallback')).toEqual([{ reason: 'user-choice' }]);
  });

  it('useAlternative() after a solve clears the token, so the form is blocked again', async () => {
    const { el } = mount({}, mock);
    el.start();
    await waitForState(el, 'instruction');
    mock.press('current');
    await driveUntil(el, (ms) => mock.advance(ms), ['success']);
    expect(el.token).not.toBeNull();
    el.useAlternative();
    expect(el.state).toBe('fallback');
    expect(el.token).toBeNull();
    expect(el.value).toBe('');
    expect(el.checkValidity()).toBe(false);
  });

  it('reset() returns to idle and clears the token', async () => {
    const { el } = mount({}, mock);
    el.start();
    await waitForState(el, 'instruction');
    mock.press('current');
    await driveUntil(el, (ms) => mock.advance(ms), ['success']);
    expect(el.token).not.toBeNull();
    el.reset();
    expect(el.state).toBe('idle');
    expect(el.token).toBeNull();
    expect(el.checkValidity()).toBe(false);
  });

  it('ignores start() while already running', async () => {
    const { el } = mount({}, mock);
    el.start();
    el.start();
    await waitForState(el, 'instruction');
    expect(server.paths()).toEqual(['/api/challenge']);
  });

  it('uses the mock driver only when asked to', () => {
    const { el } = mount();
    expect(el.driver).toBeNull();
    el.setAttribute('driver', 'mock');
    expect(el.driver).toBeNull(); // created lazily on start()
  });

  it('shows the debug bars for the current pose with debug', async () => {
    const { el } = mount({ debug: '' }, mock);
    el.start();
    await waitForState(el, 'instruction');
    await mock.advance(100);
    const bars = shadow(el).querySelector('.bars') as HTMLElement;
    expect(bars.hidden).toBe(false);
    expect(bars.querySelectorAll('.vbar').length).toBeGreaterThanOrEqual(2);
    el.debug = false;
    expect(bars.hidden).toBe(true);
  });
});

describe('expiry timer', () => {
  it('fetches a new challenge when the challenge expires locally', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      let n = 0;
      const fetchMock = vi.fn(async () => {
        n++;
        return new Response(
          JSON.stringify({
            challengeId: `00000000-0000-4000-8000-00000000000${n}`,
            steps: ['smile'],
            holdMs: 1000,
            expiresAt: new Date(Date.now() + 30_000).toISOString(),
          }),
          { status: 201 },
        );
      });
      vi.stubGlobal('fetch', fetchMock);
      const { el } = mount({}, mock);
      await el.start();
      expect(el.state).toBe('instruction');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(30_001);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(el.state).toBe('instruction');
    } finally {
      vi.useRealTimers();
    }
  });
});
