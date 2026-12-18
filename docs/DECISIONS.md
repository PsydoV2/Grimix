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
