# @grimix/widget

`<grimix-captcha>` – a form-associated web component (Shadow DOM, no framework). The user makes a
face or a gesture, MediaPipe recognises it **on the device**, and the widget exchanges the solved
challenge for a one-time token at the Grimix server. No image ever leaves the browser.

```html
<form action="/login" method="post">
  <input type="email" name="email" required />
  <grimix-captcha api-url="https://grimix.example.com/api" lang="de"></grimix-captcha>
  <button type="submit">Absenden</button>
</form>
<script type="module">
  import '@grimix/widget'; // defines <grimix-captcha>
</script>
```

Without a bundler: copy `dist/` (incl. `chunks/`) and use
`<script src="/grimix/grimix-captcha.iife.js" defer></script>` – a tiny bootstrap that imports
`grimix-captcha.js` from the same folder. Models and WASM are served from `assets-base`
(`node packages/vision/scripts/fetch-assets.mjs <publicDir>`).

## Attributes / properties

| Attribute     | Property     | Default                      | Meaning                                           |
| ------------- | ------------ | ---------------------------- | ------------------------------------------------- |
| `api-url`     | `apiUrl`     | – (required in captcha mode) | Base URL of the backend, e.g. `https://x/api`     |
| `name`        | `name`       | `grimix-token`               | Form field name of the token                      |
| `lang`        | (`uiLang`)   | browser language, else `en`  | `de` or `en`                                      |
| `debug`       | `debug`      | off                          | Mesh / hand skeleton overlay + raw value bars     |
| `mode`        | `mode`       | `captcha`                    | `captcha` or `speedrun`                           |
| `assets-base` | `assetsBase` | `/`                          | Where `models/` and `mediapipe/wasm/` are served  |
| `driver`      | `driver`     | camera                       | `driver="mock"` or `el.driver = createMockDriver()` |

Read-only: `state` (`WidgetState`), `token`, `value`, `form`, `validity`, `validationMessage`,
`willValidate`; `checkValidity()`, `reportValidity()`. `minCompleteDelayMs` (default 1600) waits
that long after receiving a challenge before `/complete` so fast 1-step solves don't hit the
server's `MIN_SOLVE_MS` (1500).

Methods: `start()` (same as the Start button), `reset()`, `useAlternative()` (same as the "Use alternative" button: stops the camera, clears any token and fires `grimix-fallback` with `user-choice`).

**Form:** `ElementInternals.setFormValue` with the token; while there is no token,
`setValidity({ customError })` makes the browser block submit (`reportValidity` focuses the
widget). Without `ElementInternals` a hidden `<input>` is added to the light DOM and a capturing
`submit` listener blocks the form. Speedrun mode never blocks forms. Form reset resets the widget.

## Events (all `bubbles` + `composed`)

| Event             | `detail`                                                         |
| ----------------- | ---------------------------------------------------------------- |
| `grimix-verified` | `{ token, steps, durationMs }` (`durationMs`: challenge received → last pose done) |
| `grimix-error`    | `{ code, message }` – `code` is an API error code or `network`, `config`, `camera`, `model_load`, `invalid_response`, `expired`, `http_error` |
| `grimix-fallback` | `{ reason: 'no-camera' \| 'permission-denied' \| 'unsupported' \| 'user-choice' }` |
| `grimix-stats`    | `{ model, fps, inferenceMs, delegate, modelBytes, videoBytesSent: 0 }`, ≤ 4/s |
| `grimix-request`  | `{ endpoint, requestBytes, responseBytes, status }` per API call (status 0 = network error) |
| `grimix-speedrun` | widget-local: `{ timeMs, steps, rank }` when a speedrun finishes  |
| `grimix-state`    | widget-local: `{ state }` on every state change                  |

States: `idle → requesting-camera → loading-model → instruction ⇄ holding → step-done → verifying
→ success`, plus `error` (with retry) and `fallback`. Expired / unknown / already-used challenges
(404/409, or the local expiry timer) are renewed automatically; 422 shows a playful failure and a
retry button that fetches a new challenge.

## Theming

CSS custom properties `--grimix-accent` (default `#7C5CFF`), `--grimix-bg`, `--grimix-fg`, `--grimix-radius`, `--grimix-font` (default: inherited from the page), parts
`::part(container)`, `stage`, `video`, `message`, `button`, `alt-button`. Light/dark follows
`prefers-color-scheme`; `prefers-reduced-motion` disables animations. All styles live in
`src/styles.ts`.

## Mock driver (no camera, no MediaPipe)

Synthetic signals run through the same sequencer, so server calls, form and events are real.

```js
import { createMockDriver } from '@grimix/widget';
el.driver = createMockDriver(); // or <grimix-captcha driver="mock">
```

| Key                       | Pose                                                    |
| ------------------------- | ------------------------------------------------------- |
| `1` `2` `3` `4` `5`       | smile, blink_left, blink_right, brows_up, mouth_open    |
| `6` `7` `8` `9` `0` `-`   | thumb_up, victory, open_palm, closed_fist, i_love_you, pointing_up |
| `Space`                   | the pose currently asked for                            |
| `N`                       | toggle "nobody in view"                                 |

Hold the key for the hold time. Keys typed into inputs are ignored. Programmatic API:
`press(id | 'current')`, `unpress(id?)`, `setPresent(bool)`, `advance(ms)`, `dispose()`; options
`{ keyboard, autoRun, frameIntervalMs, loadDelayMs, delegate, modelBytes }` – `autoRun: false`
gives virtual time for deterministic tests. Custom drivers implement `GrimixDriver` (`src/driver.ts`).

## Example page

```sh
# terminal 1 – backend (CORS only needed for the direct ?api= mode)
pnpm --filter @grimix/server build
GRIMIX_SECRET=<32+ chars> CORS_ORIGIN=https://localhost:5174 pnpm --filter @grimix/server start
# terminal 2 – example (fetches models/WASM into examples/public once, HTTPS on all interfaces)
pnpm --filter @grimix/widget dev
```

Open `https://localhost:5174/plain.html` (or the `Network:` URL on a phone, accept the
self-signed certificate). `/api` is proxied to `GRIMIX_API_TARGET` (default
`http://localhost:3001`), so page and API share one origin. Query options: `?mock`, `?debug`,
`?lang=de`, `?mode=speedrun`, `?api=http://localhost:3001/api` (direct, needs `CORS_ORIGIN` set to
the page origin). `GRIMIX_DEV_HTTP=1` serves plain HTTP. Submitting shows the posted token; verify
it with

```sh
curl -X POST http://localhost:3001/api/verify -H "Authorization: Bearer <secret>" \
  -H "Content-Type: application/json" -d '{"token":"<token>"}'
```

## Build

`pnpm --filter @grimix/widget build` → `dist/grimix-captcha.js` (ESM), `dist/chunks/*` (lazy
`@grimix/vision` and MediaPipe), `dist/grimix-captcha.iife.js`, `dist/types/*.d.ts`.
`scripts/check-bundle.mjs` fails the build if the initial bundle contains MediaPipe, vision or zod
code and prints gzip sizes (initial ≈ 15 KB gzip).
