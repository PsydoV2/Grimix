/**
 * Hard localhost guard. The bypass demo must only ever talk to a Grimix backend running on
 * the same machine. There is deliberately no flag or env variable to override this.
 */

/** Hostnames as `URL#hostname` reports them (IPv6 literals keep their brackets). */
export const ALLOWED_HOSTNAMES: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

export class LocalhostOnlyError extends Error {
  override name = 'LocalhostOnlyError';
}

/**
 * Parses `apiUrl` and returns it only if it points at this machine.
 * Throws `LocalhostOnlyError` for anything else: other hosts, look-alikes such as
 * `localhost.evil.com` or `127.0.0.1.nip.io`, userinfo tricks like `http://localhost@evil.com`,
 * and non-HTTP schemes.
 */
export function assertLocalApi(apiUrl: string): URL {
  let url: URL;
  try {
    url = new URL(apiUrl);
  } catch {
    throw new LocalhostOnlyError(`"${apiUrl}" is not a valid URL.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new LocalhostOnlyError(`Only http(s) URLs are supported, got "${url.protocol}".`);
  }
  if (url.username !== '' || url.password !== '') {
    throw new LocalhostOnlyError('URLs with credentials (user:pass@host) are not allowed.');
  }
  // WHATWG URL parsing already lowercases hostnames and normalises IPv4 forms like `127.1`.
  if (!ALLOWED_HOSTNAMES.includes(url.hostname)) {
    throw new LocalhostOnlyError(
      `Host "${url.hostname}" is not this machine. The bypass demo only runs against ` +
        `${ALLOWED_HOSTNAMES.join(', ')}.`,
    );
  }
  return url;
}

/** Non-throwing variant, handy for tests and the CLI. */
export function isLocalApi(apiUrl: string): boolean {
  try {
    assertLocalApi(apiUrl);
    return true;
  } catch {
    return false;
  }
}
