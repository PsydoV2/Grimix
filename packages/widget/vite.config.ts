import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// ESM library build: dist/grimix-captcha.js (+ lazily loaded chunks for @grimix/vision and
// MediaPipe). Everything is bundled so the output also runs directly in a browser.
export default defineConfig({
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    minify: true,
    lib: {
      entry: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
      formats: ['es'],
      fileName: () => 'grimix-captcha.js',
    },
    rollupOptions: {
      output: { chunkFileNames: 'chunks/[name]-[hash].js', minify: true },
    },
  },
});
