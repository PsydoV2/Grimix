/**
 * Core logic of the bypass demo: fetch a challenge, wait like a human would, then claim
 * every pose was held, without ever touching a camera. Exported as functions so the tests
 * can drive them against an in-process server; the CLI in `cli.ts` is a thin wrapper.
 */
import {
  apiErrorSchema,
  challengeResponseSchema,
  completeResponseSchema,
  verifyResponseSchema,
  type ChallengeResponse,
  type CompleteRequest,
  type VerifyResponse,
} from '@grimix/shared';
import { assertLocalApi } from './guard.js';

/** Same default as the server's `MIN_SOLVE_MS`. */
export const DEFAULT_MIN_SOLVE_MS = 1500;
/** Extra wait on top of the minimum, so the server clock is definitely past it. */
export const DEFAULT_MARGIN_MS = 250;

export class ApiCallError extends Error {
  override name = 'ApiCallError';
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface DemoOptions {
  /** API base URL, e.g. `http://localhost:3001/api`. Must point at localhost. */
  api: string;
  minSolveMs?: number;
  marginMs?: number;
  /** Progress output; defaults to doing nothing. */
  log?: (line: string) => void;
  /** Injectable for tests. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export interface SolveResult {
  challenge: ChallengeResponse;
  token: string;
  expiresAt: string;
  waitedMs: number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** How long to wait before claiming success: the server's minimum or the total hold time. */
export function computeWaitMs(
  challenge: Pick<ChallengeResponse, 'steps' | 'holdMs'>,
  minSolveMs = DEFAULT_MIN_SOLVE_MS,
  marginMs = DEFAULT_MARGIN_MS,
): number {
  return Math.max(minSolveMs, challenge.steps.length * challenge.holdMs) + marginMs;
}

/**
 * Builds a `/complete` body that looks exactly like what the real widget sends: each pose
 * "held" a little longer than required, completion times spread over the waiting period and
 * some very believable client stats.
 */
export function fakeCompletion(
  challenge: ChallengeResponse,
  waitedMs: number,
  random: () => number = Math.random,
): CompleteRequest {
  const n = challenge.steps.length;
  return {
    challengeId: challenge.challengeId,
    steps: challenge.steps.map((id, i) => ({
      id,
      heldMs: challenge.holdMs + Math.floor(random() * 120),
      completedAtMs: Math.round((waitedMs * (i + 1)) / n),
    })),
    clientStats: { fps: 30, inferenceMs: 12, delegate: 'GPU' },
  };
}

/** Strips trailing slashes and appends the endpoint path. */
function endpoint(base: URL, path: string): string {
  return `${base.href.replace(/\/+$/, '')}/${path}`;
}

async function postJson(
  doFetch: typeof fetch,
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<unknown> {
  const res = await doFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const parsed = apiErrorSchema.safeParse(json);
    const code = parsed.success ? parsed.data.error.code : 'unknown';
    const message = parsed.success ? parsed.data.error.message : `HTTP ${res.status}`;
    throw new ApiCallError(res.status, code, message);
  }
  return json;
}

/** Fetches a challenge, waits and completes it without a camera. Returns the one-time token. */
export async function solveChallenge(options: DemoOptions): Promise<SolveResult> {
  const base = assertLocalApi(options.api);
  const doFetch = options.fetch ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const log = options.log ?? (() => {});

  const challenge = challengeResponseSchema.parse(
    await postJson(doFetch, endpoint(base, 'challenge'), undefined),
  );
  log(`Challenge ${challenge.challengeId}`);
  log(`  The server wants: ${challenge.steps.join(' → ')} (hold each ${challenge.holdMs} ms)`);

  const waitedMs = computeWaitMs(challenge, options.minSolveMs, options.marginMs);
  log(`  Pretending to pull faces and wave hands for ${waitedMs} ms… (no camera was harmed)`);
  await sleep(waitedMs);

  const body = fakeCompletion(challenge, waitedMs);
  log(
    `  Claiming: ${body.steps.map((s) => `${s.id} held ${s.heldMs} ms`).join(', ')}, ` +
      `on a totally real GPU at 30 fps`,
  );
  const completed = completeResponseSchema.parse(
    await postJson(doFetch, endpoint(base, 'complete'), body),
  );
  return { challenge, token: completed.token, expiresAt: completed.expiresAt, waitedMs };
}

/** Calls `/verify` like a website backend would. The secret is sent, never logged. */
export async function verifyToken(
  options: Pick<DemoOptions, 'api' | 'fetch'> & { token: string; secret: string },
): Promise<VerifyResponse> {
  const base = assertLocalApi(options.api);
  const json = await postJson(
    options.fetch ?? fetch,
    endpoint(base, 'verify'),
    { token: options.token },
    { Authorization: `Bearer ${options.secret}` },
  );
  return verifyResponseSchema.parse(json);
}
