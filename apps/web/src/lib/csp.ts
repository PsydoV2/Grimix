/**
 * Content-Security-Policy for the landing page, delivered as `<meta http-equiv>` (a second layer:
 * the static export cannot set HTTP headers, configure the web server too if you can).
 *
 * `'unsafe-inline'` in script-src is a build-time placeholder: `scripts/csp-hashes.mjs` replaces
 * it in `out/*.html` with the SHA-256 hashes of Next's inline bootstrap scripts, so the shipped
 * pages only allow those exact scripts.
 */

export const DEFAULT_API_URL = 'http://localhost:3001/api';

/** Origin of the API URL (`http://localhost:3001`), or null if the URL is not absolute http(s). */
export function apiOrigin(apiUrl: string): string | null {
  try {
    const url = new URL(apiUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** The API URL baked in at build time (`NEXT_PUBLIC_GRIMIX_API_URL`), with the local default. */
export function resolveApiUrl(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : DEFAULT_API_URL;
}

export function buildCsp(apiUrl: string): string {
  const api = apiOrigin(apiUrl);
  const connect = ["'self'", ...(api ? [api] : [])];
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // 'wasm-unsafe-eval': MediaPipe compiles its WASM runtime. 'unsafe-inline' is replaced by
    // hashes after the build (see above).
    'script-src': ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'"],
    // Inline styles: the widget's Shadow DOM <style> and React style attributes.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'font-src': ["'self'"],
    'connect-src': connect,
    'media-src': ["'self'", 'blob:', 'mediastream:'],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}
