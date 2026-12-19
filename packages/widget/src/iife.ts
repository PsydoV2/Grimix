/**
 * Classic-script entry (`dist/grimix-captcha.iife.js`): a tiny bootstrap that loads the ESM
 * build next to it (`grimix-captcha.js`, which defines the element and keeps MediaPipe in
 * lazily loaded chunks). Usage: `<script src=".../grimix-captcha.iife.js" defer></script>`.
 */
(() => {
  const script = document.currentScript as HTMLScriptElement | null;
  const base = script?.src || document.baseURI;
  const url = new URL('./grimix-captcha.js', base).href;
  import(/* @vite-ignore */ url).catch((error: unknown) => {
    console.error('[grimix] failed to load', url, error);
  });
})();
