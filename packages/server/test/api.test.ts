import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  CHALLENGE_IDS,
  apiErrorSchema,
  challengeResponseSchema,
  completeResponseSchema,
  healthResponseSchema,
  modelForChallenge,
  verifyResponseSchema,
  type ChallengeId,
  type ChallengeResponse,
} from '@grimix/shared';
import { MemoryStore } from '../src/store.js';
import type { ChallengeRecord } from '../src/router.js';
import {
  ALLOWED_ORIGIN,
  SECRET,
  createHarness,
  newChallenge,
  solution,
  verify,
  type Harness,
} from './helpers.js';

let h: Harness;

afterEach(async () => {
  await h?.close();
});

function expectApiError(body: unknown, code: string): void {
  const parsed = apiErrorSchema.parse(body);
  expect(parsed.error.code).toBe(code);
  expect(parsed.error.message.length).toBeGreaterThan(0);
}

/** Issues a challenge, waits long enough and completes it; returns the token. */
async function solve(harness: Harness): Promise<{ token: string; challenge: ChallengeResponse }> {
  const challenge = await newChallenge(harness.app);
  harness.clock.advance(harness.config.minSolveMs);
  const res = await request(harness.app)
    .post('/api/complete')
    .send(solution(challenge))
    .expect(200);
  return { token: completeResponseSchema.parse(res.body).token, challenge };
}

function otherPose(id: ChallengeId): ChallengeId {
  const same = CHALLENGE_IDS.find(
    (c) => c !== id && modelForChallenge(c) === modelForChallenge(id),
  );
  if (!same) throw new Error('no alternative pose');
  return same;
}

describe('POST /api/challenge', () => {
  it('returns 201 with a valid ChallengeResponse', async () => {
    h = createHarness();
    const res = await request(h.app).post('/api/challenge').expect(201);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    const challenge = challengeResponseSchema.parse(res.body);
    expect(challenge.challengeId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(challenge.holdMs).toBe(1000);
    expect(Date.parse(challenge.expiresAt)).toBe(h.clock.now() + 90_000);
  });

  it('picks 1–2 distinct steps from one model only (sampled)', async () => {
    h = createHarness({ RATE_LIMIT_PER_MINUTE: '1000' });
    const lengths = new Set<number>();
    const models = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const { steps } = await newChallenge(h.app);
      expect(steps.length).toBeGreaterThanOrEqual(1);
      expect(steps.length).toBeLessThanOrEqual(2);
      expect(new Set(steps).size).toBe(steps.length);
      expect(new Set(steps.map(modelForChallenge)).size).toBe(1);
      lengths.add(steps.length);
      models.add(modelForChallenge(steps[0]!));
    }
    expect(lengths).toEqual(new Set([1, 2]));
    expect(models).toEqual(new Set(['face', 'hand']));
  });

  it('issues a unique id per challenge', async () => {
    h = createHarness();
    const a = await newChallenge(h.app);
    const b = await newChallenge(h.app);
    expect(a.challengeId).not.toBe(b.challengeId);
  });
});

describe('happy path: challenge → complete → verify', () => {
  it('issues a one-time token that verifies once', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    h.clock.advance(2000);

    const complete = await request(h.app)
      .post('/api/complete')
      .send(solution(challenge))
      .expect(200);
    const { token, expiresAt } = completeResponseSchema.parse(complete.body);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Date.parse(expiresAt)).toBe(h.clock.now() + 120_000);

    const res = await verify(h.app, token).expect(200);
    expect(verifyResponseSchema.parse(res.body)).toEqual({
      success: true,
      steps: challenge.steps,
      solvedAt: new Date(h.clock.now()).toISOString(),
    });
  });

  it('accepts a request without clientStats', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    h.clock.advance(1500);
    const { clientStats: _ignored, ...body } = solution(challenge);
    await request(h.app).post('/api/complete').send(body).expect(200);
  });
});

describe('POST /api/complete', () => {
  it('404 not_found for an unknown challenge', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    const res = await request(h.app)
      .post('/api/complete')
      .send({ ...solution(challenge), challengeId: crypto.randomUUID() })
      .expect(404);
    expectApiError(res.body, 'not_found');
  });

  it('404 expired once the challenge TTL has passed (fake time)', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    h.clock.advance(90_000);
    const res = await request(h.app).post('/api/complete').send(solution(challenge)).expect(404);
    expectApiError(res.body, 'expired');
  });

  it('still accepts a challenge just before the TTL ends', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    h.clock.advance(89_999);
    await request(h.app).post('/api/complete').send(solution(challenge)).expect(200);
  });

  it('409 already_used when a solved challenge is replayed', async () => {
    h = createHarness();
    const { challenge } = await solve(h);
    const res = await request(h.app).post('/api/complete').send(solution(challenge)).expect(409);
    expectApiError(res.body, 'already_used');
  });

  it('422 step_mismatch for a wrong pose', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    h.clock.advance(2000);
    const body = solution(challenge);
    body.steps[0]!.id = otherPose(challenge.steps[0]!);
    const res = await request(h.app).post('/api/complete').send(body).expect(422);
    expectApiError(res.body, 'step_mismatch');
  });

  it('422 step_mismatch for the right poses in the wrong order', async () => {
    h = createHarness({ RATE_LIMIT_PER_MINUTE: '1000' });
    let challenge = await newChallenge(h.app);
    while (challenge.steps.length < 2) challenge = await newChallenge(h.app);
    h.clock.advance(2000);
    const body = solution(challenge);
    body.steps.reverse();
    const res = await request(h.app).post('/api/complete').send(body).expect(422);
    expectApiError(res.body, 'step_mismatch');
  });

  it('422 step_mismatch for a missing or extra step', async () => {
    h = createHarness({ RATE_LIMIT_PER_MINUTE: '1000' });
    let two = await newChallenge(h.app);
    while (two.steps.length < 2) two = await newChallenge(h.app);
    let one = await newChallenge(h.app);
    while (one.steps.length !== 1) one = await newChallenge(h.app);
    h.clock.advance(2000);

    const missing = solution(two);
    missing.steps.pop();
    expectApiError(
      (await request(h.app).post('/api/complete').send(missing).expect(422)).body,
      'step_mismatch',
    );

    const extra = solution(one);
    extra.steps.push({ id: otherPose(one.steps[0]!), heldMs: 1000, completedAtMs: 3000 });
    expectApiError(
      (await request(h.app).post('/api/complete').send(extra).expect(422)).body,
      'step_mismatch',
    );
  });

  it('422 hold_too_short when a pose was held less than holdMs', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    h.clock.advance(2000);
    const body = solution(challenge);
    body.steps[0]!.heldMs = challenge.holdMs - 1;
    const res = await request(h.app).post('/api/complete').send(body).expect(422);
    expectApiError(res.body, 'hold_too_short');
  });

  it('422 too_fast when solved faster than MIN_SOLVE_MS on the server clock', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    h.clock.advance(1499);
    // Client claims plausible timings; the server must not trust them.
    const body = solution(challenge);
    body.steps.forEach((step) => (step.completedAtMs = 5000));
    const res = await request(h.app).post('/api/complete').send(body).expect(422);
    expectApiError(res.body, 'too_fast');
  });

  it('honours a custom MIN_SOLVE_MS', async () => {
    h = createHarness({ MIN_SOLVE_MS: '4000' });
    const challenge = await newChallenge(h.app);
    h.clock.advance(3000);
    expectApiError(
      (await request(h.app).post('/api/complete').send(solution(challenge)).expect(422)).body,
      'too_fast',
    );
  });

  it('a failed attempt consumes the challenge (no brute force)', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    h.clock.advance(2000);
    const wrong = solution(challenge);
    wrong.steps[0]!.id = otherPose(challenge.steps[0]!);
    await request(h.app).post('/api/complete').send(wrong).expect(422);
    const res = await request(h.app).post('/api/complete').send(solution(challenge)).expect(409);
    expectApiError(res.body, 'already_used');
  });

  it('a too-fast attempt also consumes the challenge', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    await request(h.app).post('/api/complete').send(solution(challenge)).expect(422);
    h.clock.advance(2000);
    await request(h.app).post('/api/complete').send(solution(challenge)).expect(409);
  });

  it('an invalid body does not consume the challenge', async () => {
    h = createHarness();
    const challenge = await newChallenge(h.app);
    h.clock.advance(2000);
    await request(h.app)
      .post('/api/complete')
      .send({ challengeId: challenge.challengeId, steps: [] })
      .expect(400);
    await request(h.app).post('/api/complete').send(solution(challenge)).expect(200);
  });

  it.each([
    ['empty body', {}],
    ['non-uuid challengeId', { challengeId: 'abc', steps: [] }],
    [
      'unknown pose',
      {
        challengeId: '0b0a8f3e-1f39-4c8e-9f3a-2a4b0c1d2e3f',
        steps: [{ id: 'moonwalk', heldMs: 1000, completedAtMs: 2000 }],
      },
    ],
    [
      'negative heldMs',
      {
        challengeId: '0b0a8f3e-1f39-4c8e-9f3a-2a4b0c1d2e3f',
        steps: [{ id: 'smile', heldMs: -1, completedAtMs: 2000 }],
      },
    ],
    [
      'too many steps',
      {
        challengeId: '0b0a8f3e-1f39-4c8e-9f3a-2a4b0c1d2e3f',
        steps: ['smile', 'brows_up', 'mouth_open'].map((id) => ({
          id,
          heldMs: 1000,
          completedAtMs: 2000,
        })),
      },
    ],
    ['array body', [1, 2, 3]],
  ])('400 bad_request for %s', async (_name, body) => {
    h = createHarness();
    const res = await request(h.app).post('/api/complete').send(body).expect(400);
    expectApiError(res.body, 'bad_request');
  });

  it('400 bad_request for malformed JSON', async () => {
    h = createHarness();
    const res = await request(h.app)
      .post('/api/complete')
      .set('Content-Type', 'application/json')
      .send('{"challengeId": ')
      .expect(400);
    expectApiError(res.body, 'bad_request');
  });

  it('400 bad_request for a non-JSON content type', async () => {
    h = createHarness();
    const res = await request(h.app)
      .post('/api/complete')
      .set('Content-Type', 'text/plain')
      .send('hello')
      .expect(400);
    expectApiError(res.body, 'bad_request');
  });

  it('413 bad_request for a body over the size limit', async () => {
    h = createHarness();
    const res = await request(h.app)
      .post('/api/complete')
      .send({ padding: 'x'.repeat(10_000) })
      .expect(413);
    expectApiError(res.body, 'bad_request');
  });
});

describe('POST /api/verify', () => {
  it('second verify of the same token → used', async () => {
    h = createHarness();
    const { token } = await solve(h);
    await verify(h.app, token).expect(200);
    const res = await verify(h.app, token).expect(200);
    expect(res.body).toEqual({ success: false, reason: 'used' });
  });

  it('expired token → expired (fake time)', async () => {
    h = createHarness();
    const { token } = await solve(h);
    h.clock.advance(120_000);
    const res = await verify(h.app, token).expect(200);
    expect(res.body).toEqual({ success: false, reason: 'expired' });
  });

  it('token just before expiry still verifies', async () => {
    h = createHarness();
    const { token } = await solve(h);
    h.clock.advance(119_999);
    const res = await verify(h.app, token).expect(200);
    expect(res.body.success).toBe(true);
  });

  it('unknown token → invalid', async () => {
    h = createHarness();
    const res = await verify(h.app, 'not-a-real-token').expect(200);
    expect(res.body).toEqual({ success: false, reason: 'invalid' });
  });

  it('401 unauthorized for a wrong secret, without consuming the token', async () => {
    h = createHarness();
    const { token } = await solve(h);
    const res = await verify(h.app, token, `${SECRET}x`).expect(401);
    expectApiError(res.body, 'unauthorized');
    expect((await verify(h.app, token).expect(200)).body.success).toBe(true);
  });

  it.each([
    ['no header', undefined],
    ['empty bearer', 'Bearer '],
    ['wrong scheme', `Basic ${SECRET}`],
    ['secret without scheme', SECRET],
    ['short secret', 'Bearer x'],
  ])('401 unauthorized for %s', async (_name, header) => {
    h = createHarness();
    const req = request(h.app).post('/api/verify');
    if (header !== undefined) req.set('Authorization', header);
    const res = await req.send({ token: 'abc' }).expect(401);
    expectApiError(res.body, 'unauthorized');
  });

  it('400 bad_request for a body without token', async () => {
    h = createHarness();
    const res = await request(h.app)
      .post('/api/verify')
      .set('Authorization', `Bearer ${SECRET}`)
      .send({ nope: true })
      .expect(400);
    expectApiError(res.body, 'bad_request');
  });

  it('is not limited by the per-IP widget rate limit', async () => {
    h = createHarness({ RATE_LIMIT_PER_MINUTE: '2' });
    await request(h.app).post('/api/challenge').expect(201);
    await request(h.app).post('/api/challenge').expect(201);
    await request(h.app).post('/api/challenge').expect(429);
    for (let i = 0; i < 5; i++) await verify(h.app, 'whatever').expect(200);
  });
});

describe('rate limiting', () => {
  it('429 rate_limited after RATE_LIMIT_PER_MINUTE requests to /challenge', async () => {
    h = createHarness({ RATE_LIMIT_PER_MINUTE: '3' });
    for (let i = 0; i < 3; i++) await request(h.app).post('/api/challenge').expect(201);
    const res = await request(h.app).post('/api/challenge').expect(429);
    expectApiError(res.body, 'rate_limited');
    expect(res.headers['ratelimit-policy']).toBeDefined();
  });

  it('/challenge and /complete share one per-IP budget', async () => {
    h = createHarness({ RATE_LIMIT_PER_MINUTE: '2' });
    const challenge = await newChallenge(h.app);
    h.clock.advance(2000);
    await request(h.app).post('/api/complete').send(solution(challenge)).expect(200);
    const res = await request(h.app).post('/api/complete').send(solution(challenge)).expect(429);
    expectApiError(res.body, 'rate_limited');
  });
});

describe('CORS', () => {
  it('sets Access-Control-Allow-Origin for an allowed origin', async () => {
    h = createHarness();
    const res = await request(h.app)
      .post('/api/challenge')
      .set('Origin', ALLOWED_ORIGIN)
      .expect(201);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
  });

  it('answers preflight requests for allowed origins', async () => {
    h = createHarness();
    const res = await request(h.app)
      .options('/api/complete')
      .set('Origin', 'https://grimix.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');
    expect(res.status).toBeLessThan(300);
    expect(res.headers['access-control-allow-origin']).toBe('https://grimix.example');
    expect(res.headers['access-control-allow-methods']).toContain('POST');
  });

  it('omits the header for other origins', async () => {
    h = createHarness();
    const res = await request(h.app)
      .post('/api/challenge')
      .set('Origin', 'https://evil.example')
      .expect(201);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('errors and misc', () => {
  it('JSON 404 for unknown routes', async () => {
    h = createHarness();
    expectApiError((await request(h.app).get('/nope').expect(404)).body, 'not_found');
    expectApiError((await request(h.app).get('/api/challenge').expect(404)).body, 'not_found');
  });

  it('500 internal without stack traces when a store fails', async () => {
    const failing = new MemoryStore<ChallengeRecord>();
    failing.set = () => Promise.reject(new Error('store exploded'));
    h = createHarness({}, { challenges: failing });
    const res = await request(h.app).post('/api/challenge').expect(500);
    expectApiError(res.body, 'internal');
    expect(JSON.stringify(res.body)).not.toMatch(/store exploded|at |\.ts|\.js/);
    expect(h.logs.join('\n')).toContain('store exploded');
    await failing.close();
  });

  it('sets security headers via helmet and hides x-powered-by', async () => {
    h = createHarness();
    const res = await request(h.app).get('/health').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('GET /health returns status, uptime and version', async () => {
    h = createHarness();
    h.clock.advance(5_500);
    const res = await request(h.app).get('/health').expect(200);
    const body = healthResponseSchema.parse(res.body);
    expect(body).toEqual({ status: 'ok', uptimeS: 5, version: expect.any(String) });
    expect(body.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('never logs request bodies or IPs during normal operation', async () => {
    h = createHarness();
    await solve(h);
    expect(h.logs).toEqual([]);
  });
});
