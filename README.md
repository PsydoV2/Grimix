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

> **Status: work in progress.** The backend is published as a Docker image
> (`ghcr.io/psydov2/grimix`); the widget is not on npm yet – you build its files from this
> repository ([Quickstart](#quickstart)).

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

### The three pieces – and where each one goes

Every Grimix setup has exactly three pieces, and they live in three different places:

| #   | Piece              | What it is                                                                      | Where it goes                                                                                                             |
| --- | ------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Grimix backend** | Small Node service that hands out challenges and one-time tokens                 | A **Docker container** on a server of yours (image `ghcr.io/psydov2/grimix`), reachable over HTTPS                         |
| 2   | **Widget files**   | The `<grimix-captcha>` JavaScript, the two AI models and the MediaPipe WASM      | **Static files on your website**, served from the same origin as the page with the form                                   |
| 3   | **Token check**    | About 15 lines of code that ask the Grimix backend "is this token real?"         | **Your website backend** – the code that already handles the form submit                                                  |

```text
  Browser ──── loads widget files ────▶ your website (static files)          ← piece 2
     │
     │  POST /api/challenge, /api/complete
     ▼
  Grimix backend (Docker)                                                     ← piece 1
     ▲
     │  POST /api/verify  +  Authorization: Bearer GRIMIX_SECRET
     │
  your website backend (form handler)                                         ← piece 3
```

Two settings tie the pieces together. Get these two right and everything else has working
defaults:

- **`CORS_ORIGIN`** – set in the backend's `.env`. The origin of the page that shows the captcha,
  e.g. `https://www.example.com`. Only pages from this origin may talk to the API from the browser.
- **`GRIMIX_SECRET`** – a random string of at least 32 characters. Set in the backend's `.env`
  **and** in your website backend (same value). It never goes into the browser.

Now pick a path:

- **[A. Try it locally](#a-try-it-locally)** – everything on your machine, nothing to host, 5 minutes.
- **[B. Add Grimix to your own website](#b-add-grimix-to-your-own-website)** – backend on your
  server with Docker, widget in your site, token check in your backend.

### Prerequisites

- **Docker** with Compose v2 (`docker compose …`) – runs the backend.
- **Node.js 24** and **pnpm 12** (`corepack enable`; the version is pinned in `package.json`) – only
  needed on the machine where you **build the widget files** (and the landing page), not on the
  server.
- Internet access once for `pnpm install` and the first build: the two MediaPipe models are
  downloaded from Google's model storage **at build time** and from then on served by you.
- A webcam – optional, there is a keyboard demo.

### A. Try it locally

**1. Build the widget and the landing page.** From the root of your copy of this repository:

```bash
corepack enable
pnpm install
pnpm build
```

`pnpm build` compiles all packages, copies the MediaPipe WASM files, downloads
`face_landmarker.task` (3.8 MB) and `gesture_recognizer.task` (8.4 MB) (cached afterwards) and
writes the static landing page to `apps/web/out/`.

**2. Start the backend in Docker.** Create its config file from the template:

```bash
cp packages/server/.env.example packages/server/.env
```

Open `packages/server/.env` and put a random string into `GRIMIX_SECRET=` – for example the output
of

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

`CORS_ORIGIN=http://localhost:3000` in the template is already right for the local landing page.
Then start the released image and check that it is alive:

```bash
docker compose -f packages/server/docker-compose.yml up -d
curl http://localhost:3001/health
# {"status":"ok","uptimeS":3,"version":"0.1.0"}
```

> No Docker? `pnpm --filter @grimix/server dev` runs the same backend directly with Node (watch
> mode, reads the same `packages/server/.env`).

**3. Start the landing page** in a second terminal:

```bash
pnpm --filter @grimix/web start      # serves apps/web/out on port 3000
# or the Next.js dev server with hot reload: pnpm --filter @grimix/web dev
```

Open **<http://localhost:3000>** and tick "I'm human". No camera (or no desire to be filmed by your
own laptop)? Open **<http://localhost:3000/?mock>** or pick _Keyboard_ under _Demo options_: hold
`Space` for the pose that is asked for.

**4. Stop the backend** when you are done:

```bash
docker compose -f packages/server/docker-compose.yml down
```

> If port 3000 is taken, `serve` silently picks a random port – check its output – and you have to
> add that origin to `CORS_ORIGIN` (then `docker compose … up -d` again). The page talks to
> `http://localhost:3001/api` by default; see `NEXT_PUBLIC_GRIMIX_API_URL` under
> [Configuration](#landing-page-appsweb).

#### Camera, HTTPS and phones

Browsers only grant camera access in a **secure context**: `https://` or `localhost`. Opening the
dev server via your LAN IP over plain HTTP will not work (the widget falls back with
`unsupported`). To test on a phone in the same Wi-Fi, use one of the HTTPS dev pages, which serve
a self-signed certificate on all interfaces – open the `Network:` URL Vite prints and accept the
warning:

- `pnpm --filter @grimix/vision dev` – the raw detection / calibration page (port 5173), see
  [`packages/vision/README.md`](packages/vision/README.md).
- `pnpm --filter @grimix/widget dev` – the widget in a plain HTML form (port 5174, `/api` proxied
  to the local backend), see [`packages/widget/README.md`](packages/widget/README.md).

`pnpm dev` starts every package's dev server in parallel (backend, vision page, widget example,
landing page). The backend part needs `packages/server/.env`, otherwise it refuses to start.

### B. Add Grimix to your own website

The examples use two made-up addresses – replace them with your own everywhere:

- `https://www.example.com` – **your website**, the page with the form
- `https://grimix-api.example.com` – **the Grimix backend**, a (sub)domain pointing at your server

#### Step 1 – Run the backend on your server with Docker

On the server you need Docker and nothing else: no checkout of this repository, no Node, no edits
to the compose file. Create a folder and download two files into it:

```bash
mkdir -p /opt/grimix && cd /opt/grimix
curl -fsSLO https://raw.githubusercontent.com/PsydoV2/Grimix/main/packages/server/docker-compose.yml
curl -fsSL -o .env https://raw.githubusercontent.com/PsydoV2/Grimix/main/packages/server/.env.example
```

Open `.env` and change these four lines (leave the rest as it is):

```dotenv
# random, at least 32 characters – e.g. the output of: openssl rand -hex 32
GRIMIX_SECRET=<your secret>
# origin of the page with the form: scheme + host (+ port), no path, no trailing slash.
# Several sites: comma-separated, e.g. https://www.example.com,https://example.com
CORS_ORIGIN=https://www.example.com
# publish on localhost only – the outside world comes in through the reverse proxy (step 2)
GRIMIX_PUBLISH=127.0.0.1:3001
# there is exactly one reverse proxy in front, so trust its X-Forwarded-For header
TRUST_PROXY=true
```

Start it and check it:

```bash
docker compose up -d
docker compose ps                     # STATUS turns "healthy" after a few seconds
curl http://127.0.0.1:3001/health     # {"status":"ok",...}
```

That is the whole backend installation:

```text
/opt/grimix/
├── docker-compose.yml   ← downloaded, never edited
└── .env                 ← your settings (contains the secret – keep it private)
```

Later: `docker compose pull && docker compose up -d` updates to the latest release
(`GRIMIX_VERSION=0.1.0` in `.env` pins one); after changing `.env`, `docker compose up -d` applies
it; `docker compose logs` shows why it does not start.

> **Exactly one container.** Challenges and tokens live in the memory of one process. Several
> replicas behind a load balancer do not work – instance A does not know the challenge instance B
> issued. A restart forgets open challenges, which only costs users a retry.

#### Step 2 – Make the backend reachable over HTTPS

Point `grimix-api.example.com` at your server and let your web server terminate TLS and forward to
the container. nginx:

```nginx
server {
  server_name grimix-api.example.com;
  # listen 443 ssl; ssl_certificate …; – as for any other HTTPS site, e.g. via Let's Encrypt

  location / {
    proxy_pass http://127.0.0.1:3001;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Caddy is a one-liner: `grimix-api.example.com { reverse_proxy 127.0.0.1:3001 }`. Hosting panels
such as Plesk have a "proxy to a local port" option or accept the `location` block as additional
nginx directives. Check from your laptop:

```bash
curl https://grimix-api.example.com/health
```

Your **API URL** is now **`https://grimix-api.example.com/api`** – the widget needs it in step 4.

#### Step 3 – Put the widget files on your website

On your development machine (Node + pnpm), in this repository:

```bash
pnpm install
pnpm build
```

Afterwards everything the browser needs is in `apps/web/public/`. Copy these three folders into the
**web root** of your website (the folder your web server serves as `/`):

```bash
cp -r apps/web/public/grimix apps/web/public/models apps/web/public/mediapipe /path/to/your/webroot/
```

Your website then looks like this:

```text
<web root>/
├── grimix/
│   ├── grimix-captcha.js         ← the widget (ES module) – this is what you include
│   ├── grimix-captcha.iife.js    ← optional loader for a classic <script defer>
│   └── chunks/                   ← loaded on demand, must stay next to grimix-captcha.js
├── models/
│   ├── face_landmarker.task      ← face model (3.8 MB)
│   └── gesture_recognizer.task   ← hand model (8.4 MB)
├── mediapipe/
│   └── wasm/                     ← MediaPipe runtime (vision_wasm_*.js / .wasm)
├── index.html                    ← your pages, as before
└── …
```

- `grimix/` may live in any folder, as long as `chunks/` stays next to `grimix-captcha.js`.
- `models/` and `mediapipe/` belong side by side. If they are not in the web root, tell the widget
  where they are with `assets-base`, e.g. `assets-base="/static/"` for `/static/models/…` and
  `/static/mediapipe/wasm/…`.
- The site must be served over **HTTPS** (camera), `.wasm` files as `application/wasm` (default in
  nginx, Apache and Caddy), and a `Permissions-Policy` header – if you send one – must allow the
  camera (`camera=(self)`, not `camera=()`).

#### Step 4 – Add the captcha to your form

Put the element inside the `<form>` and load the script once per page:

```html
<form action="/login" method="post">
  <input type="email" name="email" required />

  <grimix-captcha api-url="https://grimix-api.example.com/api"></grimix-captcha>

  <button type="submit">Log in</button>
</form>

<script type="module" src="/grimix/grimix-captcha.js"></script>
```

That is all on the page. The browser refuses to submit the form until the captcha is solved;
afterwards the form sends an extra field **`grimix-token`** along with `email`. Language, debug
overlay, theming, events and React / Next.js: see [Embedding the widget](#embedding-the-widget).

If your site sends a **Content-Security-Policy**, it has to allow the API and MediaPipe:

```text
connect-src 'self' https://grimix-api.example.com;
script-src  'self' 'wasm-unsafe-eval';
worker-src  'self' blob:;
media-src   'self' blob: mediastream:;
style-src   'self' 'unsafe-inline';
```

#### Step 5 – Check the token in your website backend

The browser can claim anything, so your form handler has to ask the Grimix backend whether the
token is real – with the secret from step 1, which your website backend gets as an environment
variable (`GRIMIX_SECRET`, same value as in `/opt/grimix/.env`):

```ts
// in your form handler, e.g. POST /login (Node 18+)
const res = await fetch('https://grimix-api.example.com/api/verify', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.GRIMIX_SECRET}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ token: req.body['grimix-token'] }),
});
const { success } = await res.json();
if (!success) return res.status(400).send('Captcha not solved'); // missing, expired or already used
// … go on with the login as usual
```

Each token works **once** and for 120 s. curl, error codes and a typed version:
[Verify the token on your backend](#verify-the-token-on-your-backend).

#### When it does not work

| Symptom                                                         | Likely cause and fix                                                                                                      |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `docker compose up` stops with "set GRIMIX_SECRET …"            | `.env` is not next to `docker-compose.yml`, or `GRIMIX_SECRET` / `CORS_ORIGIN` is empty                                   |
| Container keeps restarting                                      | `docker compose logs` – usually the secret is shorter than 32 characters or `CORS_ORIGIN` is not a valid origin           |
| Widget shows a network error, browser console says "CORS"       | `CORS_ORIGIN` does not match the page's origin exactly (`https` vs `http`, `www.` or not, port, trailing `/`)             |
| Widget says the camera is not supported, never asks for it      | Page is not on HTTPS, or a `Permissions-Policy` header blocks `camera`                                                    |
| 404 for `/models/…` or `/mediapipe/wasm/…` in the network tab   | Folders not in the web root – copy them there or set `assets-base`                                                        |
| Console reports a CSP violation                                 | Add the directives from step 4 to your policy                                                                             |
| `/api/verify` answers `401`                                     | Your website backend uses a different `GRIMIX_SECRET` than the Grimix backend                                             |
| `/api/verify` answers `success: false`                          | `reason` says why: `used` (verified twice), `expired` (older than 120 s), `invalid` (unknown token)                   |
| All visitors get `429` at the same time                         | Behind a proxy without `TRUST_PROXY=true`, so everyone shares the proxy's IP                                              |

## Embedding the widget

### Plain HTML

Which files go where is described in [Quickstart B, step 3](#step-3--put-the-widget-files-on-your-website):
`grimix/` (the widget incl. `chunks/`), `models/` and `mediapipe/wasm/` on your own origin. Without
a full `pnpm build`, `pnpm --filter @grimix/widget... build` builds just the widget
(`packages/widget/dist`) and `node packages/vision/scripts/fetch-assets.mjs <webroot>` puts
`models/` and `mediapipe/wasm/` in place.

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

Setting it up on a server with Docker Compose (two downloaded files, four lines in `.env`) is
walked through step by step in
[Quickstart B, step 1](#step-1--run-the-backend-on-your-server-with-docker). Besides the values
shown there, `.env` takes every variable from [Configuration](#backend-packagesserver) plus
`GRIMIX_VERSION` (pin a release such as `0.1.0`).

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
