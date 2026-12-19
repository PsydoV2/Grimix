# Grimix

> **What captchas could look like with today's on-device AI.**
> _So könnten Captchas mit heutiger On-Device-KI aussehen._

Grimix is a captcha where you pull a face or make a hand gesture at your camera, and a tiny AI
model recognises it **live in your browser** – on a laptop or a mid-range phone. Smile, raise
your eyebrows, throw a peace sign, done. Not a single video frame leaves your device.

Grimix is a **playful tech showcase**. It is explicitly **not** a production bot protection and
**not** a replacement for reCAPTCHA, hCaptcha or Turnstile. If you put it in front of your login
form, a bot will get in in about two seconds and twenty lines of code – we even ship that script
([`tools/bypass-demo`](tools/bypass-demo)). Read [Security & limitations](#security--limitations)
before you get ideas.

> **Status: work in progress.** Nothing is published to npm or a container registry yet; you run
> everything from this repository.

## Features

- **11 poses** – 5 faces (smile, wink left, wink right, eyebrows up, mouth open) and 6 hand
  gestures (thumb up, victory, open palm, fist, rock on, pointing up), as single steps or
  two-step sequences with a hold timer.
- **Runs on the device** – Google MediaPipe Tasks Vision (FaceLandmarker / GestureRecognizer) via
  WASM + WebGL, GPU with automatic CPU fallback, lazy-loaded only after you press Start.
- **Live stats panel** – FPS, inference time, delegate, model size, the widget's network log and
  a proud counter that says **0 bytes of video sent**.
- **AI-vision mode** – debug overlay with the 478-point face mesh or the hand skeleton plus the
  raw model scores, so you can watch the model think.
- **Speedrun mode** – five poses against the clock, local leaderboard (localStorage only).
- **Keyboard demo** – no camera? Press keys instead of pulling faces (`?mock`).
- **Framework-agnostic web component** – `<grimix-captcha>` with Shadow DOM, real form
  integration (`ElementInternals`), events, theming via CSS custom properties, German and English.
- **Small, boring backend** – Express, in-memory store, one-time tokens, a shared secret for
  verification, Docker image ~135 MB.

## How it works

The browser does the recognition, the Grimix backend hands out challenges and one-time tokens,
and **your** website backend checks the token with a secret. The servers only ever see challenge
IDs, step IDs, hold times and tokens.

```mermaid
sequenceDiagram
    autonumber
    participant U as Browser<br/>(grimix-captcha + MediaPipe)
    participant G as Grimix backend<br/>(packages/server)
    participant W as Your website backend
    U->>G: POST /api/challenge
    G-->>U: challengeId, steps (e.g. smile → brows_up), holdMs, expiresAt
    Note over U: Camera → on-device model → poses held.<br/>No image, video or landmarks leave the device.
    U->>G: POST /api/complete (challengeId, steps, heldMs)
    G-->>U: one-time token
    U->>W: submit form incl. grimix-token
    W->>G: POST /api/verify (Bearer GRIMIX_SECRET, token)
    G-->>W: { success: true, steps, solvedAt } – token is now burnt
```

## Repository layout

pnpm workspace, TypeScript everywhere (strict, ESM).

| Path                                         | Package               | What it is                                                                                      |
| -------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------- |
| [`packages/shared`](packages/shared)         | `@grimix/shared`      | The contract: challenge catalogue, API schemas (zod), event types                               |
| [`packages/vision`](packages/vision)         | `@grimix/vision`      | Detection logic without UI: lazy MediaPipe loader, rules, pure sequencer, stats + a dev page     |
| [`packages/widget`](packages/widget)         | `@grimix/widget`      | The `<grimix-captcha>` web component, mock driver, example page                                  |
| [`packages/server`](packages/server)         | `@grimix/server`      | Express backend: `/api/challenge`, `/api/complete`, `/api/verify`, `/health`; Dockerfile, PM2   |
| [`apps/web`](apps/web)                       | `@grimix/web`         | Landing page with the live demo (Next.js static export)                                         |
| [`tools/bypass-demo`](tools/bypass-demo)     | `@grimix/bypass-demo` | Educational script that beats your **local** backend without a camera                           |
| [`docs`](docs)                               |                       | [Concept](docs/CONCEPT.md) (German), [decisions](docs/DECISIONS.md), [calibration](docs/calibration.md) |

Every package has its own README with the details; this one gets you from zero to demo.

## Quickstart

### Prerequisites

- **Node.js 24** (current LTS)
- **pnpm 12** via Corepack: `corepack enable` (the version is pinned in `package.json`)
- Internet access once for `pnpm install` and the first build (the two MediaPipe models are
  downloaded from Google's model storage **at build time** and then served by you)
- Docker – optional, only for running the backend in a container
- A webcam – optional, there is a keyboard demo

### 1. Install and build

From the root of your copy of this repository:

```bash
corepack enable
pnpm install
pnpm build
```

`pnpm build` compiles all packages in dependency order, copies the MediaPipe WASM files and
downloads `face_landmarker.task` (3.8 MB) and `gesture_recognizer.task` (8.4 MB) into
`apps/web/public/` (cached afterwards), and writes the static landing page to `apps/web/out/`.

### 2. Start the backend

The server needs a secret (at least 32 characters) and the origin of the page that embeds the
widget. Generate a secret with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Then start it (Git Bash / macOS / Linux):

```bash
GRIMIX_SECRET=<your 32+ char secret> CORS_ORIGIN=http://localhost:3000 pnpm --filter @grimix/server start
```

PowerShell:

```powershell
$env:GRIMIX_SECRET = '<your 32+ char secret>'; $env:CORS_ORIGIN = 'http://localhost:3000'
pnpm --filter @grimix/server start
```

Or copy `packages/server/.env.example` to `packages/server/.env`, fill it in and run
`pnpm --filter @grimix/server dev` (watch mode, loads `.env`). Check it is alive:

```bash
curl http://localhost:3001/health
# {"status":"ok","uptimeS":3,"version":"0.1.0"}
```

### 3. Start the landing page

In a second terminal, either the Next.js dev server:

```bash
pnpm --filter @grimix/web dev
```

or the production build you just made (`apps/web/out/` is plain static files):

```bash
pnpm --filter @grimix/web start      # = npx serve@14 out -l 3000
```

Open **<http://localhost:3000>** and tick "I'm human". No camera (or no desire to be filmed by your
own laptop)? Open **<http://localhost:3000/?mock>** or pick _Keyboard_ under _Demo options_: hold `Space` for
the pose that is asked for.

> If port 3000 is taken, `serve` silently picks a random port – check its output – and you have to
> add that origin to `CORS_ORIGIN`. The page talks to `http://localhost:3001/api` by default; see
> `NEXT_PUBLIC_GRIMIX_API_URL` below.

### Camera, HTTPS and phones

Browsers only grant camera access in a **secure context**: `https://` or `localhost`. Opening the
dev server via your LAN IP over plain HTTP will not work (the widget falls back with
`unsupported`). To test on a phone in the same Wi-Fi, use one of the HTTPS dev pages, which serve
a self-signed certificate on all interfaces – open the `Network:` URL Vite prints and accept the
warning:

- `pnpm --filter @grimix/vision dev` – the raw detection / calibration page (port 5173), see
  [`packages/vision/README.md`](packages/vision/README.md).
- `pnpm --filter @grimix/widget dev` – the widget in a plain HTML form (port 5174, `/api` proxied
  to the local backend), see [`packages/widget/README.md`](packages/widget/README.md).

### All at once

`pnpm dev` starts every package's dev server in parallel (server, vision page, widget example,
landing page). The server part needs `packages/server/.env`, otherwise it refuses to start.

## Embedding the widget

### Plain HTML

Serve the widget's `dist/` folder (incl. `chunks/`) and the assets (`models/`,
`mediapipe/wasm/`) from your own origin. `node packages/vision/scripts/fetch-assets.mjs <publicDir>`
puts the assets in place; `packages/widget/dist` is the widget.

```html
<form action="/login" method="post">
  <input type="email" name="email" required />
  <grimix-captcha api-url="https://grimix.example.com/api" lang="en"></grimix-captcha>
  <button type="submit">Log in</button>
</form>

<script type="module" src="/grimix/grimix-captcha.js"></script>
<!-- or the tiny classic-script bootstrap: <script src="/grimix/grimix-captcha.iife.js" defer></script> -->
```

The element is form-associated: until a challenge is solved the browser refuses to submit the
form, afterwards the token is submitted as `grimix-token`.

| Attribute     | Default                     | Meaning                                                     |
| ------------- | --------------------------- | ----------------------------------------------------------- |
| `api-url`     | – (required)                | Base URL of the Grimix backend, e.g. `https://x.example/api` |
| `name`        | `grimix-token`              | Name of the form field                                      |
| `lang`        | browser language, else `en` | `de` or `en`                                                |
| `debug`       | off                         | Face mesh / hand skeleton overlay and raw score bars        |
| `mode`        | `captcha`                   | `captcha` or `speedrun` (speedrun never blocks forms)       |
| `assets-base` | `/`                         | Where `models/` and `mediapipe/wasm/` are served            |
| `driver`      | camera                      | `mock` = keyboard demo                                      |

Methods: `start()`, `reset()`, `useAlternative()`. Theming: `--grimix-accent`, `--grimix-bg`,
`--grimix-fg`, `--grimix-radius`, `--grimix-font`, `::part(container)` and friends.

### Events

All events bubble and are `composed`, so you can listen on the form or `document`.

```js
const captcha = document.querySelector('grimix-captcha');
captcha.addEventListener('grimix-verified', (e) => console.log('token', e.detail.token, e.detail.steps));
captcha.addEventListener('grimix-error', (e) => console.warn(e.detail.code, e.detail.message));
captcha.addEventListener('grimix-fallback', (e) => {
  // 'no-camera' | 'permission-denied' | 'unsupported' | 'user-choice'
  // Show your real fallback here – and remember it is now your weakest link.
  console.info('fallback:', e.detail.reason);
});
captcha.addEventListener('grimix-stats', (e) => console.debug(e.detail)); // fps, inferenceMs, videoBytesSent: 0
```

Also available: `grimix-request` (network log), `grimix-speedrun`, `grimix-state`. Full list in
[`packages/widget/README.md`](packages/widget/README.md).

### Verify the token on your backend

The token is single-use and lives `TOKEN_TTL_SECONDS` (120 s by default). Your backend sends it
to Grimix **once**, with the secret, and only accepts the form if `success` is `true`. Never call
`/verify` from the browser – the secret has to stay on your server.

```bash
curl -X POST https://grimix.example.com/api/verify \
  -H "Authorization: Bearer $GRIMIX_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"token":"<grimix-token from the form>"}'
# {"success":true,"steps":["victory","thumb_up"],"solvedAt":"2026-12-19T01:08:24.311Z"}
# second call with the same token: {"success":false,"reason":"used"}
```

```ts
// Node 18+ (built-in fetch)
async function verifyGrimix(token: string): Promise<boolean> {
  const res = await fetch('https://grimix.example.com/api/verify', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.GRIMIX_SECRET}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) throw new Error(`Grimix verify failed with HTTP ${res.status}`); // 401 = wrong secret
  const result = (await res.json()) as { success: boolean; reason?: 'invalid' | 'expired' | 'used' };
  return result.success;
}
```

`/verify` answers `200` for every well-formed request (`success: false` with `reason` `invalid`,
`expired` or `used`), `401` for a wrong or missing secret and `400` for a malformed body.

### React / Next.js

Next.js (Turbopack) refuses to bundle MediaPipe's dynamic import, so the landing page treats the
widget like any other site does: it copies `packages/widget/dist` to `public/grimix/` at build time
and imports it at runtime on the client.

```tsx
'use client';
import { useEffect } from 'react';

export function Captcha() {
  useEffect(() => {
    // Served as a static file from public/grimix/, not bundled.
    void import(/* webpackIgnore: true */ /* turbopackIgnore: true */ '/grimix/grimix-captcha.js');
  }, []);
  return <grimix-captcha api-url={process.env.NEXT_PUBLIC_GRIMIX_API_URL} assets-base="/" />;
}
```

See [`apps/web/src/components/GrimixDemo.tsx`](apps/web/src/components/GrimixDemo.tsx) for the
full version (typing via `typeof import('@grimix/widget')`, events, mode switching).

## Configuration

### Backend (`packages/server`)

Environment variables only, validated with zod at startup – an invalid or missing value aborts the
start with a list of problems (the secret is never printed). Template:
[`packages/server/.env.example`](packages/server/.env.example).

| Variable                | Default      | Meaning                                                                                             |
| ----------------------- | ------------ | --------------------------------------------------------------------------------------------------- |
| `PORT`                  | `3001`       | Listen port (binds `0.0.0.0`)                                                                       |
| `GRIMIX_SECRET`         | **required** | At least 32 characters; website backends send it as `Authorization: Bearer …` to `/api/verify`      |
| `CORS_ORIGIN`           | **required** | Comma-separated list of exact origins allowed to call the API from the browser (`https://a.example,https://b.example`) |
| `CHALLENGE_TTL_SECONDS` | `90`         | How long a challenge can be completed                                                               |
| `TOKEN_TTL_SECONDS`     | `120`        | How long an issued token can be verified                                                            |
| `MIN_SOLVE_MS`          | `1500`       | Solving faster than this (server clock) is rejected with `422 too_fast`; `0` disables the check     |
| `RATE_LIMIT_PER_MINUTE` | `30`         | Requests per IP and minute, shared by `/api/challenge` and `/api/complete`                          |
| `TRUST_PROXY`           | `false`      | `true` behind exactly one reverse proxy (so the rate limit sees the real client IP), or a number of hops |

Empty values count as unset.

### Landing page (`apps/web`)

| Variable                     | Default                     | Meaning                                                                       |
| ---------------------------- | --------------------------- | ----------------------------------------------------------------------------- |
| `NEXT_PUBLIC_GRIMIX_API_URL` | `http://localhost:3001/api` | Grimix API base URL, **inlined at build time** and added to the CSP `connect-src` |

Rebuild the page after changing it, and make sure the page's origin is in the server's
`CORS_ORIGIN`.

## Deployment

Grimix has two parts to host: the backend (a Node process) and the landing page (static files).
The backend image is published to GHCR on every release; the landing page you build and host
yourself.

### Backend image from GHCR

Every release tag `vX.Y.Z` builds the backend image and pushes it to
`ghcr.io/psydov2/grimix` (tags `latest`, `X.Y.Z` and `X.Y`, `linux/amd64`):

```bash
docker pull ghcr.io/psydov2/grimix:latest
```

On a server you need neither a checkout nor edits to the compose file: download it and the
`.env` template, set the two required values, start.

```bash
mkdir grimix && cd grimix
curl -fsSLO https://raw.githubusercontent.com/PsydoV2/Grimix/main/packages/server/docker-compose.yml
curl -fsSL -o .env https://raw.githubusercontent.com/PsydoV2/Grimix/main/packages/server/.env.example
# in .env: GRIMIX_SECRET (32+ chars) and CORS_ORIGIN (your site's origin)
docker compose up -d
docker compose pull && docker compose up -d   # later: update to the latest release
```

Everything else is optional in the same `.env`: `GRIMIX_PUBLISH` (host port, e.g.
`127.0.0.1:3001` behind a proxy, together with `TRUST_PROXY=true`) and `GRIMIX_VERSION` (pin a
release such as `0.1.0`).

### Backend with Docker / Docker Compose (local build)

The image is built from the **repository root** (multi-stage, runs as non-root, `HEALTHCHECK` on
`/health`, ~135 MB unpacked):

```bash
docker build -f packages/server/Dockerfile -t grimix-server .
docker run -d --name grimix-server -p 3001:3001 --init \
  -e GRIMIX_SECRET=<32+ chars> -e CORS_ORIGIN=https://grimix.example.com \
  grimix-server
```

Or with Compose and the build override (reads `packages/server/.env`, read-only filesystem, all
capabilities dropped):

```bash
cp packages/server/.env.example packages/server/.env   # set GRIMIX_SECRET and CORS_ORIGIN
docker compose -f packages/server/docker-compose.yml -f packages/server/docker-compose.build.yml up -d --build
curl http://localhost:3001/health
docker compose -f packages/server/docker-compose.yml down
```

The container always listens on 3001; publish another host port with `GRIMIX_PUBLISH` (e.g.
`GRIMIX_PUBLISH=127.0.0.1:3001` behind a proxy).

### Backend with PM2

```bash
pnpm install --frozen-lockfile
pnpm --filter @grimix/server... build
cp packages/server/.env.example packages/server/.env   # set GRIMIX_SECRET and CORS_ORIGIN
pm2 start packages/server/ecosystem.config.cjs          # fork mode, 1 instance
pm2 save && pm2 startup
```

> **Single instance only.** Challenges and tokens live in the memory of one process. PM2
> **cluster mode** (`-i`, `exec_mode: 'cluster'`), several containers or several replicas behind a
> load balancer are **not supported** – instance A would not know the challenge instance B issued.
> That needs a shared store such as Redis, which Grimix does not have (yet). The `Store` interface
> is async so one could be added.

### Reverse proxy

Terminate TLS in nginx, Caddy or Traefik, publish the backend on localhost only and set
`TRUST_PROXY=true` so the rate limiter uses the client IP from `X-Forwarded-For` (exactly one
trusted hop; use a number for chained proxies). Without a proxy keep `TRUST_PROXY=false`,
otherwise clients can fake their IP. An nginx snippet is in
[`packages/server/README.md`](packages/server/README.md#behind-a-reverse-proxy).

### Landing page (static hosting)

`apps/web/out/` is plain HTML/JS/CSS/fonts/WASM/models. Build it with the right API URL and put it
behind any web server with HTTPS (the camera needs it outside `localhost`):

```bash
NEXT_PUBLIC_GRIMIX_API_URL=https://api.grimix.example.com/api pnpm build
# then serve apps/web/out with nginx, Caddy, `pm2 serve apps/web/out 3000 --name grimix-web`, …
```

The page ships a strict Content-Security-Policy as a `<meta>` tag (with hashes for Next's inline
scripts). If your server can send headers, **send the same CSP as an HTTP header too** – a `<meta>`
CSP cannot express `frame-ancestors` or reporting. Copy it from `apps/web/out/index.html`. An
nginx example with caching for `models/` and `_next/static/` is in
[`apps/web/README.md`](apps/web/README.md#serve-out).

## Security & limitations

Grimix makes exactly one firm promise: **no image, no video and no landmarks leave your device.**
It does **not** promise to stop bots. Here is why, without the marketing department.

**The server has to trust the browser.** Grimix recognises your face or gesture entirely on your
device, so the server only ever receives challenge IDs, step IDs and timings – never an image. The
flip side is that a script can ask for a challenge, wait two seconds and report the "right" poses
without any camera. [`tools/bypass-demo`](tools/bypass-demo) does exactly that against your own
local backend (it refuses any host other than localhost):

```bash
# backend running locally as in the Quickstart
pnpm --filter @grimix/bypass-demo start -- --api http://localhost:3001/api
# also verify the token like a website backend would:
GRIMIX_SECRET=<same secret> pnpm --filter @grimix/bypass-demo start -- --api http://localhost:3001/api
```

No camera was harmed. That is the deliberate price of "no image leaves the device".

**Virtual cameras.** OBS and friends can feed a pre-recorded video of someone smiling into the
browser. The model is happy, the server is none the wiser.

**The fallback is the weakest link.** People without a camera (or without the wish to be on one)
need an alternative. In a real deployment the whole thing would only be as strong as whatever the
`grimix-fallback` event shows. In this showcase the fallback is… an explanation.

**What a real bot protection would need** – and what is deliberately out of scope here:
server-side cost for bots (e.g. proof-of-work), risk analysis across requests (IP reputation,
behaviour) and device / browser attestation.

**What Grimix does secure**, for what it's worth:

- Every challenge and every token is **short-lived and valid exactly once** (32 random bytes,
  base64url; no JWT). A failed `/complete` burns the challenge too, so steps cannot be brute-forced.
- `/api/verify` needs the **secret** (compared in constant time); the token is deleted on first
  use.
- Steps must match in order, each pose must be "held" `holdMs`, and solutions faster than
  **`MIN_SOLVE_MS`** (server clock) are rejected.
- **Rate limit** per IP on `/api/challenge` + `/api/complete`; strict CORS; `helmet` headers;
  4 kb body limit; no stack traces in responses.

All of that makes a bot wait about two seconds. It does not stop it. Grimix is a demo of what
on-device AI can do in a browser today – not a captcha you should rely on.

## Privacy

- **Nothing visual leaves the device.** The servers receive challenge ID, step IDs, hold times and
  optionally FPS / inference time / delegate (which the server validates and throws away).
- **Self-hosted models and WASM.** The MediaPipe WASM is copied from `node_modules`, the two
  models are downloaded once at build time; at runtime the page makes **no requests to Google,
  jsDelivr or any other CDN**.
- **MediaPipe telemetry is patched out.** `@mediapipe/tasks-vision` 1.5.0 contains a usage logger
  that POSTs to `odml.pa.googleapis.com` with no option to disable it. The repo neuters it with a
  pnpm patch ([`patches/@mediapipe__tasks-vision@1.5.0.patch`](patches)), guarded by
  `packages/vision/test/telemetry-patch.test.ts`. MediaPipe is pinned to the exact version, and the
  **patch must be re-created on every MediaPipe upgrade** (the test fails if it is missing).
- **No analytics, no cookies, no third-party fonts.** The Geist font is self-hosted; the speedrun
  leaderboard and the language choice live in `localStorage`.
- **The server logs no request bodies, headers or IPs.** IPs exist only in the rate limiter's
  memory for a minute.

## Development

| Command                                 | What it does                                                         |
| --------------------------------------- | -------------------------------------------------------------------- |
| `pnpm install`                          | Install the workspace                                                |
| `pnpm build`                            | Build all packages in dependency order (incl. the static landing page) |
| `pnpm dev`                              | All dev servers in parallel (server needs `packages/server/.env`)     |
| `pnpm test`                             | Vitest for every package (`pnpm test:watch` for watch mode)          |
| `pnpm test:e2e`                         | Playwright (Chromium) against the build output – run `pnpm build` first |
| `pnpm lint`                             | ESLint + Prettier check + `tsc` typecheck of every package           |
| `pnpm format`                           | Prettier write                                                       |
| `pnpm --filter <package> <script>`      | Run one package's script, e.g. `pnpm --filter @grimix/server dev`    |

Tests live next to each package (`packages/*/test`, `apps/web/test`, `tools/bypass-demo/test`):

- **shared** – schemas and catalogue.
- **vision** – rules and the sequencer against recorded per-frame signals (numbers only, no
  images) from real devices: hysteresis, dropout tolerance, hold timer, sequences; plus the
  telemetry-patch guard.
- **server** – every API rule with Supertest and fake timers: success, expiry, replay, wrong steps,
  too fast, wrong secret, rate limit, invalid bodies, config errors.
- **widget** – states, events, form validation and camera cleanup with happy-dom and the mock
  driver, against the real server app in-process.
- **web** – i18n key parity, formatting, CSP generation.
- **bypass-demo** – the localhost guard, and an end-to-end solve against the real server.
- **e2e** (`e2e/`, Playwright, Chromium) – the static export `apps/web/out` plus the real backend on
  `localhost:3001` (the API URL the page is built for): keyboard-driver solve, token in the form,
  `/verify` success and replay, blocked submit without token, the "No camera?" fallback flow, the
  360 px layout, a **privacy check** (any request to an origin other than the page and the API
  fails the test) and the real camera path with Chromium's fake camera (model + WASM from the own
  origin, no CSP violations, camera tracks stopped on `reset()`). One-time setup:
  `pnpm exec playwright install chromium`.

## Releases

CI ([`.github/workflows/docker-publish.yml`](.github/workflows/docker-publish.yml)) runs build,
typecheck and Vitest on every push to `main` and every pull request. A tag `vX.Y.Z` additionally
builds the backend image, pushes it to GHCR and then creates the GitHub release with generated
notes.

To cut a release, from an up-to-date, clean `main`:

```bash
script/release.sh 1.2.3          # Git Bash / POSIX shell
.\script\release.ps1 1.2.3       # PowerShell
```

The script sets the version in every workspace `package.json` (`/health` reports it), commits,
tags `v1.2.3` and pushes `main` and the tag after asking. After the very first release, set the
package to **Public** under GitHub → Packages → grimix → Package settings, otherwise servers need
`docker login ghcr.io` to pull it.

Further reading: [`docs/DECISIONS.md`](docs/DECISIONS.md) records every decision where the concept
left a question open (and where the implementation deviates from it),
[`docs/calibration.md`](docs/calibration.md) the detection thresholds and how they were measured,
[`docs/CONCEPT.md`](docs/CONCEPT.md) the original (German) concept.

## Credits & licenses

Grimix is a fun project by **Sebastian** ([@PsydoV2](https://github.com/PsydoV2)), released under
the [MIT License](LICENSE).

Built on the shoulders of:

| Component                                                                                         | License       | Used for                               |
| ------------------------------------------------------------------------------------------------- | ------------- | -------------------------------------- |
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) (`@mediapipe/tasks-vision`), © Google | Apache 2.0    | On-device face and gesture recognition (WASM) |
| `face_landmarker.task` and `gesture_recognizer.task` models, © Google                             | Apache 2.0    | The actual AI                          |
| [Geist](https://github.com/vercel/geist-font) font (`geist`), © Vercel                            | SIL OFL 1.1   | Landing page typography                |
| [Next.js](https://nextjs.org), [React](https://react.dev)                                         | MIT           | Landing page                           |
| [Express](https://expressjs.com), `helmet`, `cors`, `express-rate-limit`                          | MIT           | Backend                                |
| [zod](https://zod.dev)                                                                            | MIT           | Schemas and config validation          |

Development tooling (TypeScript, Vite, Vitest, ESLint, Prettier, tsx) is not shipped. The models
are not stored in this repository; they are downloaded from Google's model storage at build time.
