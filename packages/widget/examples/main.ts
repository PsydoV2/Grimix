/**
 * Example page wiring: options -> attributes, event log, form submit preview.
 * Query parameters: ?api=<url> (default /api via the Vite proxy), ?mock, ?debug, ?lang=de,
 * ?mode=speedrun.
 */
import '../src/index.js';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const captcha = $<HTMLElementTagNameMap['grimix-captcha']>('captcha');
const form = $<HTMLFormElement>('form');
const log = $<HTMLPreElement>('log');
const submitted = $<HTMLPreElement>('submitted');
const optMock = $<HTMLInputElement>('opt-mock');
const optDebug = $<HTMLInputElement>('opt-debug');
const optLang = $<HTMLSelectElement>('opt-lang');
const optMode = $<HTMLSelectElement>('opt-mode');

const params = new URLSearchParams(location.search);
captcha.setAttribute('api-url', params.get('api') ?? '/api');
optMock.checked = params.has('mock');
optDebug.checked = params.has('debug');
optLang.value = params.get('lang') ?? '';
optMode.value = params.get('mode') === 'speedrun' ? 'speedrun' : 'captcha';

function apply(): void {
  captcha.toggleAttribute('debug', optDebug.checked);
  if (optMock.checked) captcha.setAttribute('driver', 'mock');
  else captcha.removeAttribute('driver');
  if (optLang.value) captcha.setAttribute('lang', optLang.value);
  else captcha.removeAttribute('lang');
  captcha.setAttribute('mode', optMode.value);
}
apply();
for (const el of [optMock, optDebug, optLang, optMode]) el.addEventListener('change', apply);

let lastStats = 0;
const EVENTS = [
  'grimix-state',
  'grimix-request',
  'grimix-stats',
  'grimix-verified',
  'grimix-error',
  'grimix-fallback',
  'grimix-speedrun',
] as const;
for (const type of EVENTS) {
  captcha.addEventListener(type, (event) => {
    const detail = (event as CustomEvent).detail as unknown;
    if (type === 'grimix-stats') {
      // Keep the log readable: one stats line per second.
      if (performance.now() - lastStats < 1000) return;
      lastStats = performance.now();
    }
    const line = `${new Date().toLocaleTimeString()} ${type} ${JSON.stringify(detail)}\n`;
    log.textContent = line + (log.textContent ?? '');
  });
}
$<HTMLButtonElement>('clear').addEventListener('click', () => {
  log.textContent = '';
});

form.addEventListener('submit', (event) => {
  // Demo only: show what the browser would post instead of navigating.
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  submitted.textContent = JSON.stringify(data, null, 2);
});
