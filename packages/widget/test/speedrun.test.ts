import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGES } from '@grimix/shared';
import { createMockDriver } from '../src/mock-driver.js';
import { LEADERBOARD_KEY, readLeaderboard } from '../src/speedrun.js';
import { button, driveUntil, mount, shadow, waitForState } from './helpers.js';
import type { GrimixSpeedrunDetail } from '../src/grimix-captcha.js';

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('speedrun mode', () => {
  it('runs 5 poses locally, stores the time and offers sharing', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const mock = createMockDriver({ autoRun: false, keyboard: false });
    const { el, of } = mount({ mode: 'speedrun', lang: 'de' }, mock);
    el.removeAttribute('api-url'); // not needed in speedrun mode
    expect(button(el, 'start').textContent).toBe('Speedrun starten');
    await el.start();
    await waitForState(el, 'instruction');
    const timer = shadow(el).querySelector('.timer') as HTMLElement;
    mock.press('current');
    await driveUntil(el, (ms) => mock.advance(ms), ['success']);
    expect(timer.textContent).toMatch(/^\d+,\d s$/);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(of('grimix-request')).toEqual([]);
    expect(of('grimix-verified')).toEqual([]);
    const [done] = of<GrimixSpeedrunDetail>('grimix-speedrun');
    expect(done!.steps).toHaveLength(5);
    expect(new Set(done!.steps.map((s) => CHALLENGES[s].model)).size).toBe(1);
    expect(done!.timeMs).toBeGreaterThanOrEqual(5000);
    expect(done!.rank).toBe(1);
    expect(readLeaderboard()[0]!.timeMs).toBe(done!.timeMs);
    expect(localStorage.getItem(LEADERBOARD_KEY)).toContain(String(done!.timeMs));

    const board = shadow(el).querySelector('.leaderboard') as HTMLElement;
    expect(board.hidden).toBe(false);
    expect(board.querySelectorAll('li')).toHaveLength(1);

    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const share = button(el, 'share');
    expect(share.hidden).toBe(false);
    share.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    const seconds = (done!.timeMs / 1000).toFixed(1).replace('.', ',');
    expect(writeText).toHaveBeenCalledWith(`Grimix-Speedrun: ${seconds} s. Schaffst du das?`);

    expect(button(el, 'start').textContent).toBe('Nochmal!');
    mock.dispose();
  });

  it('still finishes when localStorage is broken', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    const mock = createMockDriver({ autoRun: false, keyboard: false });
    const { el, of } = mount({ mode: 'speedrun' }, mock);
    await el.start();
    mock.press('current');
    await driveUntil(el, (ms) => mock.advance(ms), ['success', 'error']);
    expect(el.state).toBe('success');
    expect(of<GrimixSpeedrunDetail>('grimix-speedrun')[0]!.rank).toBe(1);
    mock.dispose();
  });
});
