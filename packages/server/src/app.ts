/**
 * Builds the Express app without listening, so tests can drive it with Supertest.
 */
import { createRequire } from 'node:module';
import cors from 'cors';
import express, { type ErrorRequestHandler, type Express } from 'express';
import helmet from 'helmet';
import { API_BASE_PATH, type HealthResponse } from '@grimix/shared';
import type { Config } from './config.js';
import { HttpError, sendError } from './errors.js';
import {
  createApiRouter,
  type ChallengeRecord,
  type RouterDeps,
  type TokenRecord,
} from './router.js';
import { MemoryStore, systemClock, type Clock, type Store } from './store.js';

export type { Config } from './config.js';
export { ConfigError, loadConfig } from './config.js';
export { MemoryStore, systemClock, type Clock, type Store } from './store.js';
export type { ChallengeRecord, TokenRecord } from './router.js';

export interface Logger {
  info(message: string): void;
  error(message: string): void;
}

export interface AppDeps extends RouterDeps {
  logger: Logger;
}

const JSON_BODY_LIMIT = '4kb';

// Works from both `src/` (tsx, tests) and `dist/` (build): package.json is one level up.
const { version } = createRequire(import.meta.url)('../package.json') as { version: string };

export const consoleLogger: Logger = {
  info: (message) => console.log(message),
  error: (message) => console.error(message),
};

/** Default dependencies: in-memory stores and the system clock. */
export function createDefaultDeps(clock: Clock = systemClock): AppDeps {
  return {
    clock,
    challenges: new MemoryStore<ChallengeRecord>({ clock }),
    tokens: new MemoryStore<TokenRecord>({ clock }),
    used: new MemoryStore<true>({ clock }),
    logger: consoleLogger,
  };
}

/** Closes every store in the deps (timers, connections). */
export async function closeDeps(deps: AppDeps): Promise<void> {
  const stores: Store<unknown>[] = [deps.challenges, deps.tokens, deps.used];
  await Promise.all(stores.map((store) => store.close()));
}

export function createApp(config: Config, deps: AppDeps = createDefaultDeps()): Express {
  const startedAtMs = deps.clock.now();
  const app = express();

  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigins,
      methods: ['GET', 'POST'],
      allowedHeaders: ['Content-Type'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get('/health', (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      uptimeS: Math.max(0, Math.floor((deps.clock.now() - startedAtMs) / 1000)),
      version,
    };
    res.json(body);
  });

  app.use(API_BASE_PATH, createApiRouter(config, deps));

  app.use((_req, res) => {
    sendError(res, 404, 'not_found', 'Route not found.');
  });

  const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
    if (err instanceof HttpError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    // Errors from body-parser carry a `type` and an HTTP status (malformed JSON, too large, …).
    if (typeof err === 'object' && err !== null && 'type' in err && 'status' in err) {
      const status = Number(err.status);
      if (err.type === 'entity.parse.failed') {
        sendError(res, 400, 'bad_request', 'Malformed JSON body.');
        return;
      }
      if (status >= 400 && status < 500) {
        sendError(res, status, 'bad_request', 'Request body rejected.');
        return;
      }
    }
    // Log only the error itself: never request bodies, headers or IPs.
    const detail = err instanceof Error ? (err.stack ?? err.message) : String(err);
    deps.logger.error(`[grimix] unhandled error: ${detail}`);
    sendError(res, 500, 'internal', 'Internal server error.');
  };
  app.use(errorHandler);

  return app;
}
