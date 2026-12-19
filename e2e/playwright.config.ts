import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { API_ORIGIN, API_PORT, E2E_SECRET, WEB_ORIGIN, WEB_PORT } from './env';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const webOut = resolve(root, 'apps/web/out');
const serverEntry = resolve(root, 'packages/server/dist/server.js');

// The tests run against the build output: fail early with a clear message instead of timeouts.
const index = resolve(webOut, 'index.html');
if (!existsSync(index) || !existsSync(serverEntry)) {
  throw new Error('E2E needs the build output. Run `pnpm build` first.');
}
if (!readFileSync(index, 'utf8').includes(API_ORIGIN)) {
  throw new Error(
    `apps/web/out was built for another API URL; rebuild with NEXT_PUBLIC_GRIMIX_API_URL unset (= ${API_ORIGIN}/api).`,
  );
}

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: resolve(root, 'test-results'),
  fullyParallel: false,
  // The backend's rate limit is per IP; one worker keeps the tests independent of each other.
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 60_000,
  use: {
    baseURL: WEB_ORIGIN,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: `node "${serverEntry}"`,
      url: `${API_ORIGIN}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        PORT: String(API_PORT),
        GRIMIX_SECRET: E2E_SECRET,
        CORS_ORIGIN: WEB_ORIGIN,
        // High enough that the test suite never hits it.
        RATE_LIMIT_PER_MINUTE: '1000',
      },
    },
    {
      command: `node "${resolve(root, 'e2e/static-server.mjs')}" "${webOut}" ${WEB_PORT}`,
      url: WEB_ORIGIN,
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
