/**
 * The `/api` routes: challenge issuing, completion and server-to-server verification.
 * Every rule here is covered by `test/api.test.ts`.
 */
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  DEFAULT_HOLD_MS,
  completeRequestSchema,
  verifyRequestSchema,
  type ChallengeId,
  type ChallengeResponse,
  type CompleteResponse,
  type VerifyResponse,
} from '@grimix/shared';
import type { z } from 'zod';
import type { Config } from './config.js';
import { pickSteps, type RandomInt } from './challenge.js';
import { HttpError, sendError } from './errors.js';
import type { Clock, Store } from './store.js';

/**
 * How long expired challenges/tokens and "used" markers are kept after their TTL,
 * so late requests get a precise answer (`expired`, `already_used`, `used`) instead of
 * a generic "unknown". Bounded by the rate limit, so memory stays small.
 */
export const RETENTION_MS = 5 * 60_000;

export interface ChallengeRecord {
  steps: ChallengeId[];
  holdMs: number;
  issuedAtMs: number;
  expiresAtMs: number;
}

export interface TokenRecord {
  steps: ChallengeId[];
  solvedAtMs: number;
  expiresAtMs: number;
}

export interface RouterDeps {
  clock: Clock;
  challenges: Store<ChallengeRecord>;
  tokens: Store<TokenRecord>;
  /** Short-lived markers for consumed challenges (`c:<id>`) and verified tokens (`t:<token>`). */
  used: Store<true>;
  random?: RandomInt;
}

function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.infer<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    const first = result.error.issues[0];
    const where = first && first.path.length > 0 ? `${first.path.join('.')}: ` : '';
    throw new HttpError(
      400,
      'bad_request',
      `Invalid request body. ${where}${first?.message ?? ''}`,
    );
  }
  return result.data;
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

/** Constant-time Bearer check. Hashing first makes both buffers equal length. */
function bearerAuth(secret: string): RequestHandler {
  const expected = sha256(secret);
  return (req, res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '');
    const provided = sha256(match?.[1]?.trim() ?? '');
    if (!match || !timingSafeEqual(provided, expected)) {
      sendError(res, 401, 'unauthorized', 'Missing or invalid Authorization header.');
      return;
    }
    next();
  };
}

export function createApiRouter(config: Config, deps: RouterDeps): Router {
  const { clock, challenges, tokens, used } = deps;
  const router = Router();

  // One shared per-IP budget for the two endpoints the widget calls.
  const widgetLimiter = rateLimit({
    windowMs: 60_000,
    limit: config.rateLimitPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      sendError(res, 429, 'rate_limited', 'Too many requests. Please try again in a minute.');
    },
  });

  router.post('/challenge', widgetLimiter, async (_req, res) => {
    const now = clock.now();
    const challengeId = randomUUID();
    const record: ChallengeRecord = {
      steps: pickSteps(deps.random),
      holdMs: DEFAULT_HOLD_MS,
      issuedAtMs: now,
      expiresAtMs: now + config.challengeTtlMs,
    };
    await challenges.set(challengeId, record, config.challengeTtlMs + RETENTION_MS);
    const body: ChallengeResponse = {
      challengeId,
      steps: record.steps,
      holdMs: record.holdMs,
      expiresAt: new Date(record.expiresAtMs).toISOString(),
    };
    res.status(201).json(body);
  });

  router.post('/complete', widgetLimiter, async (req, res) => {
    const input = parseBody(completeRequestSchema, req.body);
    const usedKey = `c:${input.challengeId}`;

    // `take` makes the challenge single-use even under concurrent requests.
    const record = await challenges.take(input.challengeId);
    if (!record) {
      if (await used.get(usedKey)) {
        throw new HttpError(409, 'already_used', 'This challenge has already been used.');
      }
      throw new HttpError(404, 'not_found', 'Unknown challenge.');
    }

    const now = clock.now();
    if (now >= record.expiresAtMs) {
      throw new HttpError(404, 'expired', 'This challenge has expired. Request a new one.');
    }

    // From here on the challenge is consumed, whether the attempt succeeds or not.
    await used.set(usedKey, true, RETENTION_MS);

    const sameSteps =
      input.steps.length === record.steps.length &&
      input.steps.every((step, i) => step.id === record.steps[i]);
    if (!sameSteps) {
      throw new HttpError(422, 'step_mismatch', 'Steps do not match the challenge.');
    }
    if (input.steps.some((step) => step.heldMs < record.holdMs)) {
      throw new HttpError(422, 'hold_too_short', `Each pose must be held ${record.holdMs} ms.`);
    }
    // Measured with the server clock only; client timings are never trusted for this.
    if (now - record.issuedAtMs < config.minSolveMs) {
      throw new HttpError(422, 'too_fast', 'Solved unrealistically fast.');
    }

    const token = randomBytes(32).toString('base64url');
    const tokenRecord: TokenRecord = {
      steps: record.steps,
      solvedAtMs: now,
      expiresAtMs: now + config.tokenTtlMs,
    };
    await tokens.set(token, tokenRecord, config.tokenTtlMs + RETENTION_MS);
    const body: CompleteResponse = {
      token,
      expiresAt: new Date(tokenRecord.expiresAtMs).toISOString(),
    };
    res.status(200).json(body);
  });

  // Server-to-server: protected by the secret, deliberately not behind the per-IP widget limiter.
  router.post('/verify', bearerAuth(config.secret), async (req, res) => {
    const { token } = parseBody(verifyRequestSchema, req.body);
    const usedKey = `t:${token}`;
    let body: VerifyResponse;

    const record = await tokens.take(token);
    if (record) {
      const now = clock.now();
      if (now >= record.expiresAtMs) {
        body = { success: false, reason: 'expired' };
      } else {
        await used.set(usedKey, true, RETENTION_MS);
        body = {
          success: true,
          steps: record.steps,
          solvedAt: new Date(record.solvedAtMs).toISOString(),
        };
      }
    } else if (await used.get(usedKey)) {
      body = { success: false, reason: 'used' };
    } else {
      body = { success: false, reason: 'invalid' };
    }
    res.status(200).json(body);
  });

  return router;
}
