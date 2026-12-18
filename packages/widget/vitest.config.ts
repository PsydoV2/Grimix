import { fileURLToPath } from 'node:url';
import { defineProject } from 'vitest/config';

const src = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineProject({
  resolve: {
    // Test against the sources so `pnpm test` works without building first.
    alias: {
      '@grimix/shared': src('../shared/src/index.ts'),
      '@grimix/vision': src('../vision/src/index.ts'),
      '@grimix/server': src('../server/src/app.ts'),
    },
  },
  test: {
    name: 'widget',
    environment: 'happy-dom',
  },
});
