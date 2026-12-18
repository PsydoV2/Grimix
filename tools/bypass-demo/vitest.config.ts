import { fileURLToPath } from 'node:url';
import { defineProject } from 'vitest/config';

export default defineProject({
  resolve: {
    // Test against the sources so `pnpm test` works without building first.
    alias: {
      '@grimix/shared': fileURLToPath(
        new URL('../../packages/shared/src/index.ts', import.meta.url),
      ),
      '@grimix/server': fileURLToPath(new URL('../../packages/server/src/app.ts', import.meta.url)),
    },
  },
  test: {
    name: 'bypass-demo',
    environment: 'node',
  },
});
