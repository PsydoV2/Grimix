import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Classic <script> build: a tiny bootstrap that imports the ESM build next to it.
export default defineConfig({
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: false,
    sourcemap: false,
    minify: true,
    lib: {
      entry: fileURLToPath(new URL('./src/iife.ts', import.meta.url)),
      formats: ['iife'],
      name: 'GrimixCaptchaLoader',
      fileName: () => 'grimix-captcha.iife.js',
    },
  },
});
