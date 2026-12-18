import { describe, expect, it } from 'vitest';
import { LocalhostOnlyError, assertLocalApi, isLocalApi } from '../src/guard.js';

describe('localhost guard', () => {
  it.each([
    'http://localhost:3001/api',
    'http://localhost/api',
    'https://localhost:8443/api',
    'http://LOCALHOST:3001/api',
    'http://127.0.0.1:3001/api',
    'http://127.1:3001/api', // normalised to 127.0.0.1 by the URL parser
    'http://[::1]:3001/api',
  ])('allows %s', (url) => {
    expect(isLocalApi(url)).toBe(true);
    expect(assertLocalApi(url)).toBeInstanceOf(URL);
  });

  it.each([
    'https://example.com/api',
    'http://localhost.evil.com/api',
    'http://127.0.0.1.nip.io/api',
    'http://localhost@evil.com/api',
    'http://user:pass@localhost/api',
    'http://evil.com#@localhost/api',
    'http://evil.com/?host=localhost',
    'http://evil.com/localhost',
    'http://localhost./api',
    'http://127.0.0.2/api',
    'http://0.0.0.0:3001/api',
    'http://192.168.1.10:3001/api',
    'http://[::ffff:127.0.0.1]/api',
    'ftp://localhost/api',
    'file:///etc/passwd',
    'localhost:3001/api',
    'not a url',
    '',
  ])('blocks %s', (url) => {
    expect(isLocalApi(url)).toBe(false);
    expect(() => assertLocalApi(url)).toThrow(LocalhostOnlyError);
  });
});
