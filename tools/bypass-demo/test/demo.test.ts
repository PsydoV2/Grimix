import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeDeps, createApp, createDefaultDeps, loadConfig, type AppDeps } from '@grimix/server';
import type { ChallengeResponse } from '@grimix/shared';
import { computeWaitMs, fakeCompletion, solveChallenge, verifyToken } from '../src/demo.js';
import { run } from '../src/run.js';

const SECRET = 'bypass-demo-test-secret-0123456789abcdef';

describe('computeWaitMs / fakeCompletion', () => {
  const challenge: ChallengeResponse = {
    challengeId: '7b0d6c5e-3f1a-4b8e-9c2d-1a2b3c4d5e6f',
    steps: ['smile', 'brows_up'],
    holdMs: 1000,
    expiresAt: new Date().toISOString(),
  };

  it('waits for the larger of MIN_SOLVE_MS and the total hold time, plus a margin', () => {
    expect(computeWaitMs(challenge, 1500, 250)).toBe(2250);
    expect(computeWaitMs(challenge, 5000, 0)).toBe(5000);
  });

  it('claims every step in order, held at least holdMs', () => {
    const body = fakeCompletion(challenge, 2250, () => 0.5);
    expect(body.steps.map((s) => s.id)).toEqual(challenge.steps);
    for (const step of body.steps) expect(step.heldMs).toBeGreaterThanOrEqual(challenge.holdMs);
    expect(body.steps.map((s) => s.completedAtMs)).toEqual([1125, 2250]);
  });
});

describe('guard is applied before any network call', () => {
  it('solveChallenge refuses non-local APIs without fetching', async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    await expect(
      solveChallenge({ api: 'https://example.com/api', fetch: fetchSpy, sleep: async () => {} }),
    ).rejects.toThrow(/not this machine/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('verifyToken refuses non-local APIs without fetching', async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    await expect(
      verifyToken({
        api: 'http://localhost@evil.com/api',
        token: 't',
        secret: SECRET,
        fetch: fetchSpy,
      }),
    ).rejects.toThrow();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('the CLI exits with 1 for a remote API', async () => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await run(
      ['--', '--api', 'https://example.com/api'],
      {},
      {
        out: (l) => out.push(l),
        err: (l) => err.push(l),
      },
    );
    expect(code).toBe(1);
    expect(err.join('\n')).toMatch(/Refusing to run/);
    expect(out).toEqual([]);
  });
});

describe('against a real in-process Grimix server', () => {
  let server: Server;
  let deps: AppDeps;
  let api: string;

  beforeAll(async () => {
    // Server defaults, including MIN_SOLVE_MS=1500: the demo has to pass the real checks.
    const config = loadConfig({ GRIMIX_SECRET: SECRET, CORS_ORIGIN: 'http://localhost:3000' });
    deps = { ...createDefaultDeps(), logger: { info: () => {}, error: () => {} } };
    const app = createApp(config, deps);
    server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDeps(deps);
  });

  it('gets a token without a camera, and /verify accepts it', async () => {
    const result = await solveChallenge({ api });
    expect(result.token.length).toBeGreaterThan(20);

    const verdict = await verifyToken({ api, token: result.token, secret: SECRET });
    expect(verdict).toMatchObject({ success: true, steps: result.challenge.steps });

    // Tokens are still single-use: that part of Grimix does work.
    const replay = await verifyToken({ api, token: result.token, secret: SECRET });
    expect(replay).toEqual({ success: false, reason: 'used' });
  }, 15_000);

  it('the CLI prints the token and verify result but never the secret', async () => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await run(
      ['--api', api],
      { GRIMIX_SECRET: SECRET },
      {
        out: (l) => out.push(l),
        err: (l) => err.push(l),
      },
    );
    const all = [...out, ...err].join('\n');
    expect(err).toEqual([]);
    expect(code).toBe(0);
    expect(all).toMatch(/success: true/);
    expect(all).not.toContain(SECRET);
  }, 15_000);
});
