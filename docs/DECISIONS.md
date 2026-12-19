# Decisions & assumptions

One line per decision where the concept left a question open. Newest at the bottom, grouped by work package.

## WP0 – Setup & contracts

- **TypeScript 6.0.x instead of 7.x:** `typescript-eslint` 8.x only supports TypeScript < 6.1, so the repo pins `~6.0.3`.
- **ESM everywhere:** all packages are `"type": "module"` with `NodeNext` resolution; relative imports use `.js` extensions.
- **Shared builds to `dist/`:** `@grimix/shared` is compiled with `tsc`; consumers import the built output, so `pnpm build` must run before dependants build (pnpm `-r` runs in topological order).
- **One Vitest workspace:** root `vitest.config.ts` uses `projects` over `packages/*`, `apps/*`, `tools/*`; `pnpm test` in the root runs everything.
- **Extra event `grimix-request`:** the concept wants a network log of the widget in the stats panel; the widget fires `grimix-request` (`endpoint`, bytes, status) for each API call so the landing page does not have to patch `fetch`.
- **`completedAtMs` is relative:** milliseconds since the client received the challenge (not a wall clock timestamp), so client and server clocks do not need to agree.
- **`/verify` body:** `{ token }` as JSON (the concept only fixed the header and the response).
- **API error codes:** fixed list in `API_ERROR_CODES` (`bad_request`, `not_found`, `already_used`, `expired`, `step_mismatch`, `hold_too_short`, `too_fast`, `unauthorized`, `rate_limited`, `internal`).
- **Emoji per pose:** each challenge definition carries an emoji hint for the UI.

## WP2 – Backend

- **Expired challenge → `404 expired`:** the concept's error list for `/complete` has no 410, so an expired challenge answers 404 with code `expired`; an unknown one 404 `not_found`.
- **Failed `/complete` consumes the challenge:** once a request passes body validation and the challenge is found and not expired, the challenge is deleted (`take`) whether the checks pass or not, so steps cannot be brute-forced; a retry gets `409 already_used`. Invalid bodies (400) do not consume it.
- **Check order in `/complete`:** body (400) → exists (404 / 409) → expired (404) → steps (422 `step_mismatch`) → hold (422 `hold_too_short`) → server-side elapsed time (422 `too_fast`). `completedAtMs` from the client is validated by the schema but not used for decisions.
- **Retention after expiry:** challenges and tokens are stored 5 minutes longer than their TTL, and "used" markers live 5 minutes, so late or replayed requests get `expired` / `already_used` / `used` instead of a generic "unknown". After that they become `not_found` / `invalid`.
- **`/complete` success status:** `200` (the concept fixes `201` only for `/challenge`).
- **`/verify` with an invalid body → `400 bad_request`:** "always 200" applies to well-formed requests; a missing `token` is a client bug. Wrong/missing secret → 401 before the body is looked at. A rejected 401 call never consumes the token.
- **Secret comparison:** SHA-256 digests of provided and expected secret are compared with `crypto.timingSafeEqual`, so length differences do not leak timing.
- **Rate limit:** one shared per-IP budget (`RATE_LIMIT_PER_MINUTE`) for `/api/challenge` and `/api/complete` together (a solve costs 2 requests); `/api/verify` and `/health` are not limited (server-to-server / monitoring). `RateLimit` / `RateLimit-Policy` headers follow IETF draft 8.
- **`TRUST_PROXY=true` means one hop:** Express' `trust proxy` is set to `1`, not `true`, so clients cannot spoof `X-Forwarded-For` past the proxy; a number sets the hop count.
- **CORS:** only the configured exact origins, methods `GET, POST`, header `Content-Type`; applied globally (harmless for the server-to-server `/verify`).
- **Body limit 4 kb:** larger bodies get `413` with code `bad_request`; malformed JSON and non-JSON bodies get `400 bad_request`.
- **`clientStats` are discarded:** validated, never stored or logged.
- **Store:** async `Store<T>` interface (`get`, `set`, `delete`, `take`, `close`); three in-memory instances (challenges, tokens, used markers) with an injectable clock and an unref'd 30 s sweep timer.
- **Version in `/health`:** read from `packages/server/package.json` at runtime via `createRequire` (works from `src/` and `dist/`).
- **Dev script uses `tsx watch`:** Node 24 type stripping cannot resolve the `.js` import specifiers NodeNext requires to `.ts` files, so `tsx` (small, maintained) runs `src/server.ts`; it also loads an optional `.env` via `--env-file-if-exists`. `start` runs the compiled `dist/server.js`.
- **`esbuild` build script not allowed:** pnpm asked to approve esbuild's postinstall (via tsx); set `allowBuilds.esbuild: false` in `pnpm-workspace.yaml` because pnpm installs the platform binary as an optional dependency anyway.
- **Server tests import shared sources:** `packages/server/vitest.config.ts` aliases `@grimix/shared` to `packages/shared/src`, so `pnpm test` works without building first.
- **Listen address:** `0.0.0.0` (Docker-friendly); config only via environment variables.

## WP5 – Docker

- **Base images:** build stages use `node:24-alpine3.25` (Node 24 = current LTS, 24.24.0 at build time); the runtime stage is plain `alpine:3.25` + `libstdc++` + the Node binary copied from the node image, stripped of debug info/static symbols (`.dynsym` stays, so native addons would still load). The stock `node:24-alpine` runtime alone is ~181 MB unpacked (node 132 MB + npm/yarn/corepack/headers), which made the 150 MB target impossible. `ALPINE_VERSION` must match the Alpine release of the node image (build args `NODE_MAJOR`, `ALPINE_VERSION`).
- **Image size metric:** final image is ~135 MB unpacked (sum of layers ~142 MB) and 51.5 MB compressed. With Docker Desktop's containerd image store, `docker image ls` shows `DISK USAGE` = unpacked + compressed blobs (193 MB here; 244 MB even for bare `node:24-alpine`), so the "< 150 MB" target is measured as the unpacked size (the classic `docker images` SIZE) and the `CONTENT SIZE` column.
- **pnpm in the image:** `corepack enable` installs the version pinned in `packageManager` (pnpm 12.4.1); `pnpm install --frozen-lockfile --filter "@grimix/server..."`, then `pnpm --filter @grimix/server deploy --prod /out`. pnpm 12 deploys workspace packages without `--legacy` or `inject-workspace-packages` (it copies `@grimix/shared` with its `dist/` into the deploy's virtual store). The pnpm store is a BuildKit cache mount.
- **Build context = repo root** with a root `.dockerignore` (node_modules, dist, .next, out, .git, .claude, every `.env*` except `.env.example`, model/wasm folders, Docker files).
- **Signals / PID 1:** no tini in the image; `node` runs as PID 1 and handles SIGTERM/SIGINT itself (graceful shutdown in `server.ts`). Compose sets `init: true` (Docker's tini) and the README's `docker run` example uses `--init`. A `docker stop` takes < 1 s.
- **Runtime files owned by root**, process runs as `node` (uid/gid 1000, same as the official images); the app cannot modify its own code.
- **Compose hardening:** `read_only: true`, `tmpfs /tmp` (16 MB), `cap_drop: ALL`, `no-new-privileges`, `restart: unless-stopped`, healthcheck. `env_file: .env` (required) plus `environment` entries `${GRIMIX_SECRET:?…}` / `${CORS_ORIGIN:?…}` so Compose fails with a clear message if they are missing. Compose interpolates from `packages/server/.env` because it is the project directory of the compose file.
- **Port:** container `PORT` is pinned to 3001 in Compose (healthcheck and mapping rely on it); the host port is configurable via `GRIMIX_PUBLISH` (default `3001`, e.g. `127.0.0.1:3001` behind a proxy). The image's own `HEALTHCHECK` reads `PORT`, so `docker run -e PORT=…` still works.
- **No `pnpm`/npm in the runtime image:** the container starts with `node dist/server.js` directly; nothing is published to a registry.
- **PM2:** `packages/server/ecosystem.config.cjs` example (fork mode, `instances: 1`, `node_args: --env-file-if-exists=.env`, `kill_timeout` 12 s > the server's 10 s shutdown timeout, `max_memory_restart` 256M). Cluster mode documented as unsupported.

## WP8 – Bypass-Demo

- **Localhost guard:** the API URL is parsed with the WHATWG `URL` parser; only the hostnames `localhost`, `127.0.0.1` and `[::1]` are allowed (so `127.1` passes because the parser normalises it, `localhost.` with a trailing dot, `0.0.0.0` and other loopback addresses are refused). URLs with userinfo and non-http(s) schemes are refused too. No override flag; the guard runs inside `solveChallenge` and `verifyToken`, not only in the CLI.
- **Runs via `tsx`:** `start` runs `tsx src/cli.ts` (tsx is already in the lockfile via the server); `build` still compiles with `tsc` so `pnpm build` type-checks the package. `@grimix/shared` must be built first (it is, by `pnpm build`).
- **Wait time:** `max(MIN_SOLVE_MS, steps × holdMs) + 250 ms`; `--min-solve-ms` (default 1500, like the server) lets it match a server with a different setting. Fake `heldMs` is `holdMs + 0–119 ms`, `completedAtMs` is spread evenly over the wait, `clientStats` are a fixed 30 fps / 12 ms / GPU.
- **Integration test uses the server's real defaults:** the in-process server keeps `MIN_SOLVE_MS=1500` instead of a low value, so the test proves the demo passes the real timing check (costs ~2 s per solve). Vitest aliases `@grimix/server` and `@grimix/shared` to their sources, so tests need no build.
- **`--` separator:** pnpm forwards `--` literally to the script, so the CLI drops it before `parseArgs`.
- **`types: ["node"]`** in the package tsconfigs, because the package has no `@types/*` dependency that would pull Node types in transitively (the server gets them via `@types/express`).

## WP1 – Vision

- **MediaPipe pinned to 1.5.0** (exact) because the telemetry patch below is tied to that version; pnpm added a `minimumReleaseAgeExclude` entry because 1.5.0 is a very fresh release.
- **MediaPipe telemetry patched out:** `@mediapipe/tasks-vision` 1.5.0 POSTs usage logs to `odml.pa.googleapis.com` (no option to disable), which breaks the "no runtime requests to Google" rule, so `patches/@mediapipe__tasks-vision@1.5.0.patch` makes the logger's `flush` a no-op; a unit test guards the patch.
- **Models pinned to `float16/1`** URLs (not `latest`) for reproducible downloads.
- **Only the `vision_wasm_*` files are copied** to `public/mediapipe/wasm/` (the 37 MB mask-tracker WASM is not needed).
- **Left/right default `mirrorBlendshapeSides: false`:** the MediaPipe type docs say Left/Right refer to the subject for unmirrored input, and the detector always gets the unmirrored frame; to be confirmed at Haltepunkt 1.
- **Blink rule hysteresis on both eyes:** the closed eye uses enter 0.5 / exit 0.35, the other eye must be < 0.3 to start and may rise to < 0.45 while held.
- **Gestures must be the top category** in addition to passing the score threshold (enter 0.6 / exit 0.45), and all gesture scores are requested (`maxResults: -1`) for the debug bars.
- **Smile uses min(left, right)** as its single value, i.e. both corners must pass the threshold.
- **Dropout is measured from the first frame where the pose is lost**, so sparse frames on slow devices never reset the hold; a separate `maxFrameGapMs` (500 ms without any frame) resets it instead.
- **A step completes only on a frame where the pose is met**; `heldMs` and `completedAtMs` are floored integers, `completedAtMs` relative to the `startedAtMs` passed to `createSequence`.
- **After a step completes, the next step starts timing immediately** if its pose is already met (steps are always different poses).
- **"I can't see you" flag** turns on after 400 ms without detection.
- **Debug mesh edges come from the MediaPipe bundle** (`loadConnections`) instead of a copied table, since the bundle is loaded anyway.
- **Dev page uses `@vitejs/plugin-basic-ssl` + `--host`** for camera access from a phone on the LAN; `GRIMIX_DEV_HTTP=1` switches to plain HTTP for headless checks.
- **Recording format** (`SignalRecording` v1): per-frame `t`, `present`, blendshape or gesture scores (4 decimals) and handedness; no landmarks, no images.

## WP3 – Widget

- **No UI framework:** plain custom element with Shadow DOM; styles are one CSS string in `src/styles.ts` (single place to retheme at Haltepunkt 2).
- **Lazy vision:** `@grimix/vision` is only imported dynamically (`src/vision-lazy.ts`) after Start, for both drivers (the sequencer lives there too); MediaPipe stays in vision's own dynamic chunk. `scripts/check-bundle.mjs` fails the build if the initial bundle contains MediaPipe, vision or zod code. Initial ≈ 15 KB gzip, vision chunk ≈ 4 KB, MediaPipe JS ≈ 48 KB (+ WASM/model at runtime).
- **No zod in the widget:** responses are checked by small hand-written validators (`src/api.ts`); a test cross-checks them against the shared zod schemas. zod would have added tens of KB to the initial bundle.
- **ESM build is self-contained** (shared/vision/MediaPipe bundled, code-split), so `dist/` runs directly in a browser; the ESM entry auto-defines the element (guarded, SSR-safe).
- **IIFE = bootstrap:** `grimix-captcha.iife.js` (0.15 KB) dynamically imports `grimix-captcha.js` from its own folder, because IIFE output cannot code-split and inlining would put MediaPipe into the initial script. Consequence: the IIFE needs `dist/` next to it and defines the element asynchronously.
- **Form value as FormData:** `setFormValue(FormData{[name]: token})` so the token is submitted under the default `grimix-token` even without a `name` content attribute (browsers ignore the IDL default for string values).
- **Fallback without ElementInternals:** hidden input in the light DOM + capturing `submit` listener on the document that blocks submit (hidden inputs don't take part in constraint validation) and a `reset` listener.
- **`minCompleteDelayMs` (1600 ms):** the widget waits until this long after receiving the challenge before `/complete`, otherwise 1-step solves (≥ 1000 ms hold) would hit the server's default `MIN_SOLVE_MS` 1500 → 422. Configurable via property.
- **Renewal:** 404/409 from `/complete` and the local expiry timer fetch a new challenge automatically (same camera, model reloaded only if it changes); the timer uses `max(10 s, expiresAt − now)` against clock skew; after 5 renewals in a row without progress the widget shows an error with retry.
- **Errors release the camera:** `error` and `fallback` stop tracks and the detector; "retry" runs the full start again (permission and HTTP cache make that fast). Camera busy (`NotReadableError` etc.) is an `error` with code `camera`, not a fallback; `OverconstrainedError` counts as `no-camera`, `SecurityError` as `permission-denied`.
- **`durationMs`** in `grimix-verified` = time from receiving the challenge to the last completed pose (same as the last `completedAtMs`).
- **Widget-local events:** `grimix-speedrun { timeMs, steps, rank }` and `grimix-state { state }` in addition to the shared contract (typed in `GrimixCaptchaEventMap`); candidates for `packages/shared`.
- **Speedrun:** 5 poses from one random model, no consecutive repeats, default hold 1000 ms, timer starts when the first instruction appears (after model load), no server calls, never blocks forms, leaderboard key `grimix-speedrun-v1`.
- **Mock driver:** keys 1–9, 0, - = the 11 poses in catalogue order, Space = current pose, N = toggle presence; ignored while typing in form fields. `driver="mock"` attribute or `el.driver = createMockDriver()`; default is the camera. It sets the relevant blendshapes / gesture scores to 0.95 (incl. `browOuterUp*` for brows_up); a test asserts that every synthesised pose passes `evaluatePose`, so a rule change in vision surfaces here.
- **Debug bars** show the pose value from `evaluatePose` (with enter/exit marks) plus the raw keys, so they stay correct if a rule changes. Mesh edges are loaded only with `debug` + camera.
- **Stats throttle** uses the driver clock (≥ 250 ms between `grimix-stats`).
- **Example page:** Vite dev on port 5174 (HTTPS via basic-ssl, `--host`), `/api` proxied to `GRIMIX_API_TARGET` (default `http://localhost:3001`) to avoid mixed content from phones; `?api=` switches to direct mode (needs `CORS_ORIGIN`).
- **Tests:** happy-dom has no `ElementInternals`, so the internals path is tested with a minimal polyfill and the hidden-input path natively; the real form submit/validity was checked in Chromium via Playwright. API tests run against the real `@grimix/server` app in-process (supertest behind a `fetch` stub).
- **After WP1b / Haltepunkt 2:** default accent `#7C5CFF` (light and dark), the widget inherits the page font (`--grimix-font` to override); debug bars for `brows_up` include the geometric `browRaise`; the mock sets `browRaise` for brows_up; the camera driver keeps vision's default `frameInput: 'auto'`.

## Haltepunkte (Sebastian)

- **Haltepunkt 1 (2026-12-18):** Dev page works on phone and PC. `mirrorBlendshapeSides: false` confirmed (left/right correct). Open issues handed to WP1b: landmarks shifted left on CPU delegate, `brows_up` never reachable, ~13 FPS in the first recording.
- **Haltepunkt 2 (2026-12-18), look & feel:** accent colour electric violet `#7C5CFF`; dark-first landing page with a light theme via `prefers-color-scheme`; English first with a German toggle; self-hosted variable font **Geist** (SIL OFL) via `next/font/local` / the `geist` package – no third-party font requests. The widget keeps `font: inherit` so it adopts the host page's font.

## WP1b – Vision fixes after Haltepunkt 1

- **`mirrorBlendshapeSides: false` confirmed** on a phone and a PC (own left eye -> `eyeBlinkLeft`).
- **CPU landmark offset – not reproducible here, mitigated.** Report: with delegate CPU the face mesh and hand skeleton were drawn too far left, GPU was correct. Reproduction (`packages/vision/dev/harness.html`, MediaPipe sample images, Chrome 159 / Windows 11, headless and headed, GPU + CPU): fed the image as a video via `canvas.captureStream()` at 640×480, 480×640, 1280×720 and 640×360, CSS widths 200–1000 px, and through the real capture pipeline (Chrome fake camera from a .y4m, 640×480), and compared against detection on a canvas with the same pixels. Mean landmark offset video vs. canvas: |dx| ≤ 0.0001, |dy| ≤ 0.0012 for every case and both delegates; GPU vs. CPU mean x: face 0.3324 vs 0.3324, hand 0.3230 vs 0.3216 (< 1 px). The dev page itself (screenshots) draws the CPU mesh correctly. Statically, MediaPipe 1.5.0 feeds both delegates through the same path (`texImage2D` of the source into its WebGL canvas, size from `videoWidth/videoHeight`), so the difference must come from the device's video-to-WebGL upload/readback on the CPU graph path (e.g. camera frames with padding/visible-rect/rotation metadata on a specific browser/GPU), which this machine does not show. Mitigation: detectors get a `frameInput` option; `'auto'` (default) draws an `HTMLVideoElement` into one reusable 2D canvas at its intrinsic size and passes the canvas on the CPU delegate, so MediaPipe sees exactly what the browser paints for the preview; GPU stays direct (reported correct, no extra copy). Cost measured: `drawImage` 0.006 ms on the main thread, detect time CPU face 18.9 → 19.2 ms / hand 27.7 → 26.4 ms (noise); offsets after the change unchanged at 0.0000. The dev page has a Frame input A/B selector and shows the camera track/video size so the retest can confirm or refute this on the affected device. Regression tests: `test/frame-input.test.ts` (copy at intrinsic size, not CSS size; canvas reuse/resize; GPU direct).
- **Geometric brow signal `browRaise`.** MediaPipe's `browInnerUp` stayed ≤ 0.014 (outer ≤ 0.074) on a neutral face in the device recording and `brows_up` was never reached. New: brow-to-eye-corner-line distance / outer eye-corner distance (3D, aspect-corrected; scale/position/roll invariant), compared with a per-session neutral baseline (warm-up 0.5 s, fast down τ 300 ms, slow up τ 4 s below +5 %, frozen above, reset after 2 s without a face); `browRaise` = relative increase / 0.25. Eye corners rather than eyelids as reference because eyelids move when the brows go up (eyes widen) and when blinking. State lives in the face detector (`createBrowTracker`, reset on `close()`); the update itself is the pure `updateBrowBaseline`, so rules and sequencer stay pure. `brows_up` = blendshape path OR `browRaise` path with its own thresholds (`DEFAULT_THRESHOLDS.browRaise`, enter 0.5 / exit 0.3; the field is optional in `ThresholdConfig` for compatibility). Recordings include `browRaise`.
- **Blendshape path for `brows_up`** = max(`browInnerUp`, mean `browOuterUp*`) at 0.40 / 0.25 (was `browInnerUp` 0.50 / 0.35): neutral values stay < 0.08, so the margin is still > 5×.
- **FPS:** the Haltepunkt-1 recording has a constant ~80 ms frame interval, which points at the camera frame rate (12.5 fps in low light, or 25 fps with every second frame skipped while inference takes 40–80 ms), not at per-frame JS overhead. getUserMedia now asks for `frameRate: { ideal: 30 }`, the dev page shows the camera track's fps, bars/text update at 10 Hz (was 15 Hz), and the mesh points are filled in one path (1 fill call instead of 478). `outputFacialTransformationMatrixes` was already `false`. Detector-side per-frame work (copying 478 landmarks and 52 blendshapes into plain objects, the brow ratio) is well below 1 ms and was left as is.
- **New dev-only script** `scripts/fetch-test-images.mjs` (MediaPipe sample images for the harness, gitignored); no new dependencies.

## Orchestrator – contract updates after WP3

- **`DEFAULT_MIN_SOLVE_MS` (1500) in `@grimix/shared`:** the server config default and the widget's `/complete` delay (`DEFAULT_MIN_SOLVE_MS + 100`) now read the same constant.
- **`grimix-speedrun` and `grimix-state` are part of the shared event contract** (`GrimixEventDetailMap`); `GrimixCaptchaEventMap` in the widget is now an alias of it.
- **`pnpm lint` also runs `typecheck`:** `tsc` for the builds skips test files, so type errors in tests went unnoticed before.

## WP4 – Landingpage

- **Next.js 16.5 (Turbopack), React 19.3, static export:** `output: 'export'`, `images.unoptimized` (no `next/image` is used anyway), no rewrites/headers. One route (`/`).
- **Widget served as a static file, not bundled:** MediaPipe's bundle contains a fully dynamic `import(url)` (only used inside module workers) that Turbopack rejects as a build error. `scripts/copy-widget.mjs` copies `@grimix/widget/dist` to `public/grimix/` (gitignored) and `GrimixDemo.tsx` loads it in `useEffect` via `import(/* turbopackIgnore */ '/grimix/grimix-captcha.js')`, typed as `typeof import('@grimix/widget')`. Same embedding as a plain HTML site; the Quickstart's React snippet shows this pattern. Alternative would be `next build --webpack` (warning instead of error).
- **Fonts:** `geist` package via `next/font/local` (self-hosted): Geist Sans (text), Geist Mono (code, numbers), and **Geist Pixel Square** for the headline, wordmark, step numbers and the big "0 bytes" readout (same family, OFL; the pixel look fits the captcha/camera theme). Only the square pixel cut is imported (`geist/font/pixel/square`); `geist/font/pixel` would preload all five.
- **Colours:** dark first (`#13111c` base), light via `prefers-color-scheme`. Accent `#7C5CFF` for lines/marks; buttons and other fills with white text use `#6A48F5` (white on `#7C5CFF` is ~4.4:1, just under AA for body text); accent text uses `#B8A6FF` on dark / `#5A38E4` on light. The widget is themed via `--grimix-accent/bg/fg/radius/font` and `max-width: none`.
- **i18n:** one typed dictionary (`src/lib/messages.ts`, `de: Messages`, a test checks key parity). The static HTML is English; a stored German choice (`localStorage['grimix-lang']`, try/catch) is applied after hydration, which can flash English briefly for German users (no inline script, to keep the CSP strict). `<html lang>`, `document.title` and the meta description follow the toggle. The widget gets `lang` from the toggle.
- **Runtime widget attributes:** `api-url`, `assets-base`, `lang` are JSX attributes; `debug`, `mode`, `driver` are set with `setAttribute` in effects, because React 19 assigns props as properties once the element is defined and `el.driver = "mock"` would set a string where the widget expects a driver object.
- **One widget element for both modes:** captcha and speedrun share the same `<grimix-captcha>` inside the form (speedrun hides the email field/submit and the form gets `noValidate`), so event listeners stay attached. Mode/driver switches reset the widget (widget behaviour) and clear the page's token/stats.
- **"Test without camera"** clicks the widget's own "use alternative" button in its open shadow root (`button.alt`, the only public way to reach `fallback('user-choice')`), so `grimix-fallback` fires and the page shows its explanation with a "try the keyboard demo" button. Requested: a public `useAlternative()` method on the widget (see report).
- **Keyboard demo:** `driver="mock"`, toggled by a button or `?mock` (read after hydration, for WP7). A hint above the form explains the keys; the widget's own mock overlay shows them too.
- **Leaderboard:** the page shows the top 10 from the widget's `readLeaderboard()` (after the dynamic import) and refreshes it on `grimix-speedrun`, plus the last run's rank. The share button stays in the widget (not duplicated); the widget's own small board remains visible inside the widget.
- **Stats panel:** model name is inferred from `modelBytes` (> 6 MB = gesture_recognizer), because `grimix-stats` carries no model name; in the keyboard demo it shows "none". "Video data sent" is the running sum of `videoBytesSent` (always 0). Network log keeps the last 8 `grimix-request` entries.
- **CSP via `<meta>` (production builds only):** `default-src 'self'; script-src 'self' 'wasm-unsafe-eval' <sha256 of each inline script>; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' <API origin>; media-src 'self' blob: mediastream:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'`. Next's static export emits inline bootstrap/RSC scripts; instead of shipping `'unsafe-inline'`, `scripts/csp-hashes.mjs` hashes them post-build and moves the meta to the top of `<head>`. `style-src 'unsafe-inline'` remains (the widget's Shadow DOM `<style>` and React `style` attributes) – an accepted trade-off, styles cannot run code. `next dev` gets no CSP (HMR needs eval). A `<meta>` CSP cannot set `frame-ancestors`/reporting; send it as a header too where possible. Verified in headless Chrome with a fake camera: model + WASM load, GPU delegate, ~20 FPS, no CSP violations.
- **API URL** comes from `NEXT_PUBLIC_GRIMIX_API_URL` at build time (default `http://localhost:3001/api`); an unparsable value is left out of `connect-src` instead of widening it.
- **Lint:** `apps/web/eslint.config.js` extends the root config (ESLint 10 looks up the config per file directory) and adds `@next/eslint-plugin-next` (recommended + core-web-vitals, `no-html-link-for-pages` off: no `pages/`) and `eslint-plugin-react-hooks` (recommended). Root `.prettierignore` got `next-env.d.ts`, `**/public/grimix` and `**/public/mediapipe` (generated files; the existing `public/mediapipe` entry is anchored to the root and did not match `apps/web/public/`; Prettier only reads the root ignore file).
- **Performance budget:** first-load JS of `/` = 145.8 KB gzip (6 scripts) + 38.6 KB `noModule` polyfills that module-capable browsers never fetch; `scripts/report-size.mjs` fails the build above 200 KB. The widget (≈ 15 KB gzip) loads after hydration, MediaPipe/models only after Start.
- **Favicon:** inline `src/app/icon.svg` (avoids the `/favicon.ico` 404).
- **`grimix-stats` carries `model` (`face` | `hand`)** (requested by WP4): the landing page no longer guesses the model from its byte size. Stats are only emitted once a model session exists.
- **Public `useAlternative()` on `<grimix-captcha>`** (requested by WP4): same as the "Use alternative" button; the landing page's "Test without camera" calls it instead of clicking into the shadow DOM.
- **Not done (WP4 request 2):** no bundler-ignore comments on MediaPipe's dynamic import; serving the widget as a static file (as the landing page does) stays the documented way for Next/Turbopack.

## WP6 – Documentation

- **Root README in English** (German tagline only); it covers pitch to deployment and links the package READMEs for details instead of duplicating every table. The widget attribute table and the server config table are repeated there because they are what integrators need first.
- **`LICENSE`:** MIT, "Copyright (c) 2026 Sebastian" (concept default). Third-party licenses (MediaPipe + models Apache 2.0, Geist SIL OFL 1.1, runtime deps MIT) are listed in the README; the models are not committed, they are downloaded at build time.
- **`docs/CONCEPT.md` stays the original concept;** only a short German note at the top points to this file and the README for deviations.
