import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config.js';
import { SECRET, testEnv } from './helpers.js';

describe('loadConfig', () => {
  it('applies the documented defaults', () => {
    expect(loadConfig(testEnv)).toEqual({
      port: 3001,
      secret: SECRET,
      corsOrigins: ['http://localhost:3000', 'https://grimix.example'],
      challengeTtlMs: 90_000,
      tokenTtlMs: 120_000,
      minSolveMs: 1500,
      rateLimitPerMinute: 30,
      trustProxy: false,
    });
  });

  it('reads every variable', () => {
    const config = loadConfig({
      ...testEnv,
      PORT: '8080',
      CORS_ORIGIN: ' https://a.example , https://b.example:8443 ',
      CHALLENGE_TTL_SECONDS: '60',
      TOKEN_TTL_SECONDS: '30',
      MIN_SOLVE_MS: '2000',
      RATE_LIMIT_PER_MINUTE: '5',
      TRUST_PROXY: 'true',
    });
    expect(config).toMatchObject({
      port: 8080,
      corsOrigins: ['https://a.example', 'https://b.example:8443'],
      challengeTtlMs: 60_000,
      tokenTtlMs: 30_000,
      minSolveMs: 2000,
      rateLimitPerMinute: 5,
      trustProxy: 1,
    });
  });

  it.each([
    ['false', false],
    ['0', false],
    ['TRUE', 1],
    ['2', 2],
  ])('parses TRUST_PROXY=%s', (value, expected) => {
    expect(loadConfig({ ...testEnv, TRUST_PROXY: value }).trustProxy).toBe(expected);
  });

  it('throws when GRIMIX_SECRET is missing', () => {
    expect(() => loadConfig({ CORS_ORIGIN: 'http://localhost:3000' })).toThrow(
      /GRIMIX_SECRET is required/,
    );
  });

  it('treats an empty GRIMIX_SECRET as missing', () => {
    expect(() => loadConfig({ ...testEnv, GRIMIX_SECRET: '' })).toThrow(ConfigError);
  });

  it('throws when GRIMIX_SECRET is shorter than 32 characters, without echoing it', () => {
    const short = 'too-short-secret-value';
    let message = '';
    try {
      loadConfig({ ...testEnv, GRIMIX_SECRET: short });
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      message = (error as Error).message;
    }
    expect(message).toMatch(/GRIMIX_SECRET must be at least 32 characters/);
    expect(message).not.toContain(short);
  });

  it('throws when CORS_ORIGIN is missing or empty', () => {
    expect(() => loadConfig({ GRIMIX_SECRET: SECRET })).toThrow(/CORS_ORIGIN is required/);
    expect(() => loadConfig({ GRIMIX_SECRET: SECRET, CORS_ORIGIN: ' , ' })).toThrow(
      /CORS_ORIGIN must contain at least one origin/,
    );
  });

  it('rejects origins with a path or without a scheme', () => {
    expect(() => loadConfig({ ...testEnv, CORS_ORIGIN: 'https://a.example/' })).toThrow(
      /CORS_ORIGIN/,
    );
    expect(() => loadConfig({ ...testEnv, CORS_ORIGIN: 'localhost:3000' })).toThrow(/CORS_ORIGIN/);
  });

  it.each([
    ['PORT', 'abc'],
    ['PORT', '70000'],
    ['CHALLENGE_TTL_SECONDS', '0'],
    ['TOKEN_TTL_SECONDS', '-5'],
    ['MIN_SOLVE_MS', '1.5'],
    ['RATE_LIMIT_PER_MINUTE', 'lots'],
    ['TRUST_PROXY', 'maybe'],
  ])('rejects invalid %s=%s', (name, value) => {
    expect(() => loadConfig({ ...testEnv, [name]: value })).toThrow(new RegExp(name));
  });

  it('reports all problems at once', () => {
    expect(() => loadConfig({})).toThrow(/GRIMIX_SECRET[\s\S]*CORS_ORIGIN/);
  });
});
