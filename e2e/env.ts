/** Shared settings of the E2E setup (Playwright config and tests). */

/** Port of the static server for `apps/web/out`. */
export const WEB_PORT = 4173;
export const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;

/**
 * The landing page bakes its API URL in at build time (`NEXT_PUBLIC_GRIMIX_API_URL`, default
 * `http://localhost:3001/api`), so the backend must run exactly there.
 */
export const API_PORT = 3001;
export const API_ORIGIN = `http://localhost:${API_PORT}`;
export const API_URL = `${API_ORIGIN}/api`;

/** Test-only secret (not used anywhere else). */
export const E2E_SECRET = 'e2e-only-secret-0123456789abcdef0123456789abcdef';
