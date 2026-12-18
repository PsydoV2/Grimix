import type { Express } from 'express';
import request from 'supertest';
import {
  challengeResponseSchema,
  type ChallengeResponse,
  type CompleteRequest,
} from '@grimix/shared';
import { closeDeps, createApp, createDefaultDeps, type AppDeps, type Logger } from '../src/app.js';
import { loadConfig, type Config } from '../src/config.js';
import type { Clock } from '../src/store.js';

export const SECRET = 'test-secret-0123456789-abcdefghijklmnop';
export const ALLOWED_ORIGIN = 'http://localhost:3000';

export const testEnv = {
  GRIMIX_SECRET: SECRET,
  CORS_ORIGIN: `${ALLOWED_ORIGIN},https://grimix.example`,
};

/** A clock that only moves when the test says so. */
export class ManualClock implements Clock {
  constructor(private ms = Date.UTC(2026, 0, 1, 12, 0, 0)) {}
  now(): number {
    return this.ms;
  }
  advance(ms: number): void {
    this.ms += ms;
  }
}

export interface Harness {
  app: Express;
  config: Config;
  clock: ManualClock;
  deps: AppDeps;
  logs: string[];
  close(): Promise<void>;
}

export function createHarness(
  env: Record<string, string> = {},
  overrides: Partial<AppDeps> = {},
): Harness {
  const config = loadConfig({ ...testEnv, ...env });
  const clock = new ManualClock();
  const logs: string[] = [];
  const logger: Logger = {
    info: (message) => logs.push(message),
    error: (message) => logs.push(message),
  };
  const deps: AppDeps = { ...createDefaultDeps(clock), logger, ...overrides };
  const app = createApp(config, deps);
  return { app, config, clock, deps, logs, close: () => closeDeps(deps) };
}

export async function newChallenge(app: Express): Promise<ChallengeResponse> {
  const res = await request(app).post('/api/challenge').expect(201);
  return challengeResponseSchema.parse(res.body);
}

/** A body that solves the challenge correctly. */
export function solution(challenge: ChallengeResponse): CompleteRequest {
  return {
    challengeId: challenge.challengeId,
    steps: challenge.steps.map((id, i) => ({
      id,
      heldMs: challenge.holdMs,
      completedAtMs: 1200 * (i + 1),
    })),
    clientStats: { fps: 30, inferenceMs: 12, delegate: 'GPU' },
  };
}

export function verify(app: Express, token: string, secret: string = SECRET) {
  return request(app).post('/api/verify').set('Authorization', `Bearer ${secret}`).send({ token });
}
