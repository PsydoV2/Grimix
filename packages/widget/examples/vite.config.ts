import process from 'node:process';
import { fileURLToPath } from 'node:url';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Example page for <grimix-captcha> (pnpm --filter @grimix/widget dev).
// - HTTPS (self-signed) + all interfaces, so a phone on the LAN gets a secure context for the
//   camera. GRIMIX_DEV_HTTP=1 serves plain HTTP (localhost is a secure context too).
// - `/api` is proxied to the Grimix server (GRIMIX_API_TARGET, default http://localhost:3001),
//   so the page and the API share one origin (no mixed content from the phone, no CORS).
export default defineConfig({
  root: here('.'),
  publicDir: here('./public'),
  plugins: process.env.GRIMIX_DEV_HTTP ? [] : [basicSsl()],
  resolve: {
    // Work on the sources directly, no build needed.
    alias: {
      '@grimix/shared': here('../../shared/src/index.ts'),
      '@grimix/vision': here('../../vision/src/index.ts'),
    },
  },
  server: {
    host: true,
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': { target: process.env.GRIMIX_API_TARGET ?? 'http://localhost:3001' },
    },
  },
});
