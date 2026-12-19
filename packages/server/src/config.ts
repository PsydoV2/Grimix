/**
 * Server configuration, read from environment variables and validated with zod.
 * `loadConfig` is a pure function so tests can feed it any env object.
 */
import { DEFAULT_MIN_SOLVE_MS } from '@grimix/shared';
import { z } from 'zod';

export interface Config {
  port: number;
  /** Shared secret website backends send as `Authorization: Bearer <secret>` to `/api/verify`. */
  secret: string;
  /** Exact origins allowed by CORS. */
  corsOrigins: string[];
  challengeTtlMs: number;
  tokenTtlMs: number;
  minSolveMs: number;
  rateLimitPerMinute: number;
  /** Value for Express' `trust proxy` setting: `false` or the number of trusted proxy hops. */
  trustProxy: false | number;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

const MIN_SECRET_LENGTH = 32;

const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);

const originSchema = z.string().refine(
  (value) => {
    try {
      return new URL(value).origin === value;
    } catch {
      return false;
    }
  },
  { message: 'must be an origin like https://example.com (scheme + host [+ port], no path)' },
);

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(3001),
  GRIMIX_SECRET: z
    .string({ error: 'is required' })
    .min(MIN_SECRET_LENGTH, { error: `must be at least ${MIN_SECRET_LENGTH} characters long` }),
  CORS_ORIGIN: z
    .string({ error: 'is required (comma-separated list of allowed origins)' })
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    )
    .pipe(z.array(originSchema).min(1, { error: 'must contain at least one origin' })),
  CHALLENGE_TTL_SECONDS: positiveInt(90),
  TOKEN_TTL_SECONDS: positiveInt(120),
  MIN_SOLVE_MS: z.coerce.number().int().nonnegative().default(DEFAULT_MIN_SOLVE_MS),
  RATE_LIMIT_PER_MINUTE: positiveInt(30),
  TRUST_PROXY: z
    .string()
    .trim()
    .toLowerCase()
    .default('false')
    .transform((value, ctx): false | number => {
      if (value === 'false' || value === '0') return false;
      // `true` trusts exactly one hop (the reverse proxy in front of us), never the whole chain.
      if (value === 'true') return 1;
      if (/^\d+$/.test(value)) return Number(value);
      ctx.addIssue({ code: 'custom', message: 'must be true, false or a number of proxy hops' });
      return z.NEVER;
    }),
});

/** Treat empty strings like unset variables (common with docker-compose / .env files). */
function normalise(env: Record<string, string | undefined>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined && value.trim() !== '') result[key] = value;
  }
  return result;
}

/**
 * Validates the environment and returns a typed config.
 * Throws a `ConfigError` listing every problem; values are never included in the message.
 */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const parsed = envSchema.safeParse(normalise(env));
  if (!parsed.success) {
    const lines = parsed.error.issues.map((issue) => {
      const name = issue.path.filter((part) => typeof part === 'string')[0] ?? 'config';
      return `  - ${name} ${issue.message}`;
    });
    throw new ConfigError(`Invalid configuration:\n${lines.join('\n')}`);
  }
  const e = parsed.data;
  return {
    port: e.PORT,
    secret: e.GRIMIX_SECRET,
    corsOrigins: e.CORS_ORIGIN,
    challengeTtlMs: e.CHALLENGE_TTL_SECONDS * 1000,
    tokenTtlMs: e.TOKEN_TTL_SECONDS * 1000,
    minSolveMs: e.MIN_SOLVE_MS,
    rateLimitPerMinute: e.RATE_LIMIT_PER_MINUTE,
    trustProxy: e.TRUST_PROXY,
  };
}
