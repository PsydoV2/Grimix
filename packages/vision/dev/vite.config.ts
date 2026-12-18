import process from 'node:process';
import { fileURLToPath } from 'node:url';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Dev/calibration page for @grimix/vision. HTTPS (self-signed) + --host so a phone on the
// LAN gets a secure context for getUserMedia. GRIMIX_DEV_HTTP=1 serves plain HTTP instead
// (localhost is a secure context too) for headless browser checks.
export default defineConfig({
  root: here('.'),
  publicDir: here('./public'),
  plugins: process.env.GRIMIX_DEV_HTTP ? [] : [basicSsl()],
  resolve: {
    // Use the shared sources directly so the dev page works without a prior build.
    alias: { '@grimix/shared': here('../../shared/src/index.ts') },
  },
  server: { host: true },
  preview: { host: true },
});
