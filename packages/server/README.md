# @grimix/server

Small Express backend for Grimix. It issues challenges, exchanges a solved challenge for a one-time
token and lets website backends verify that token with a shared secret. It never receives images,
video or landmarks – only challenge IDs, step IDs, hold times and tokens.

## Run

```bash
pnpm --filter @grimix/server build
GRIMIX_SECRET=<32+ chars> CORS_ORIGIN=http://localhost:3000 pnpm --filter @grimix/server start
# development (watch mode, loads packages/server/.env if present)
pnpm --filter @grimix/server dev
```

> **Single instance only.** Challenges and tokens live in memory. PM2 cluster mode (or several
> containers behind a load balancer) is **not supported** without a shared store such as Redis.
> The `Store` interface in `src/store.ts` is async so a Redis implementation can be added later.

## Endpoints

| Endpoint              | Caller          | Success                                                  | Errors                       |
| --------------------- | --------------- | -------------------------------------------------------- | ---------------------------- |
| `POST /api/challenge` | Widget          | `201` `ChallengeResponse`                                | `429`                        |
| `POST /api/complete`  | Widget          | `200` `CompleteResponse` (one-time token)                | `400`, `404`, `409`, `422`, `429` |
| `POST /api/verify`    | Website backend | always `200` `VerifyResponse` (`success` or `reason`)    | `400` bad body, `401` secret |
| `GET /health`         | Monitoring      | `200` `{ status: 'ok', uptimeS, version }`               |                              |

All errors use `{ "error": { "code", "message" } }` (`ApiError` from `@grimix/shared`). Codes:

| Status | Code             | When                                                                    |
| ------ | ---------------- | ----------------------------------------------------------------------- |
| 400    | `bad_request`    | Body fails the zod schema, malformed JSON (413 for bodies over 4 kb)    |
| 401    | `unauthorized`   | `/verify` without the correct `Authorization: Bearer <GRIMIX_SECRET>`   |
| 404    | `not_found`      | Unknown challenge or route                                              |
| 404    | `expired`        | Challenge TTL passed                                                    |
| 409    | `already_used`   | Challenge was already completed (successfully or not)                   |
| 422    | `step_mismatch`  | Steps differ from the challenge (pose, order or count)                  |
| 422    | `hold_too_short` | A step's `heldMs` is below `holdMs`                                     |
| 422    | `too_fast`       | Less than `MIN_SOLVE_MS` between issuing and completing (server clock)  |
| 429    | `rate_limited`   | More than `RATE_LIMIT_PER_MINUTE` widget requests per IP and minute     |
| 500    | `internal`       | Unexpected error (no stack traces in the response)                      |

Every `/complete` attempt that reaches the step checks consumes the challenge – a wrong answer
means requesting a new challenge. `/verify` deletes the token on the first call; later calls
return `reason: 'used'`, unknown tokens `invalid`, tokens past their TTL `expired`.

## Configuration

All configuration comes from environment variables, validated at startup. Invalid values abort the
start with a list of problems (the secret is never printed). See [`.env.example`](./.env.example).

| Variable                | Default      | Meaning                                                                 |
| ----------------------- | ------------ | ----------------------------------------------------------------------- |
| `PORT`                  | `3001`       | Listen port (on `0.0.0.0`)                                              |
| `GRIMIX_SECRET`         | **required** | ≥ 32 characters, used by website backends for `/api/verify`             |
| `CORS_ORIGIN`           | **required** | Comma-separated list of allowed origins, e.g. `https://example.com`     |
| `CHALLENGE_TTL_SECONDS` | `90`         | Lifetime of a challenge                                                 |
| `TOKEN_TTL_SECONDS`     | `120`        | Lifetime of a token                                                     |
| `MIN_SOLVE_MS`          | `1500`       | Faster solutions are rejected with `422 too_fast`                       |
| `RATE_LIMIT_PER_MINUTE` | `30`         | Per IP, shared by `/api/challenge` and `/api/complete`                  |
| `TRUST_PROXY`           | `false`      | `true` behind one reverse proxy (trusts one hop), or a number of hops   |

## Docker

The image is built from the **repository root** (the pnpm workspace and `@grimix/shared` are
needed). It is a multi-stage build: pnpm compiles `@grimix/shared` and the server, `pnpm deploy
--prod` collects the production dependencies, and the runtime stage is plain Alpine with the Node
24 binary (no npm, yarn or compiler). It runs as the unprivileged `node` user (uid 1000), has a
`HEALTHCHECK` on `/health` (Node's built-in `fetch`, no curl) and is about 135 MB unpacked /
52 MB compressed.

```bash
# from the repo root
docker build -f packages/server/Dockerfile -t grimix-server .
docker run -d --name grimix-server -p 3001:3001 --init \
  -e GRIMIX_SECRET=<32+ chars> -e CORS_ORIGIN=https://example.com \
  grimix-server
curl http://localhost:3001/health   # {"status":"ok","uptimeS":3,"version":"0.1.0"}
```

### Docker Compose (on a server)

[`docker-compose.yml`](./docker-compose.yml) is ready to use as it is: it runs the released image
`ghcr.io/psydov2/grimix` and takes every setting from a `.env` next to it. No repo checkout, no
edits to the compose file:

```bash
mkdir grimix && cd grimix
curl -fsSLO https://raw.githubusercontent.com/PsydoV2/Grimix/main/packages/server/docker-compose.yml
curl -fsSL -o .env https://raw.githubusercontent.com/PsydoV2/Grimix/main/packages/server/.env.example
# in .env: set GRIMIX_SECRET and CORS_ORIGIN (optionally GRIMIX_PUBLISH, TRUST_PROXY)
docker compose up -d
docker compose ps        # STATUS shows (healthy)
docker compose logs -f
docker compose pull && docker compose up -d   # update to the latest release
```

| `.env` (Compose only) | Default  | Meaning                                                              |
| --------------------- | -------- | -------------------------------------------------------------------- |
| `GRIMIX_PUBLISH`      | `3001`   | Host port, optionally with address (`127.0.0.1:3001` behind a proxy) |
| `GRIMIX_VERSION`      | `latest` | Image tag: `latest`, a release (`0.1.0`) or a line (`0.1`)           |

Compose refuses to start if `GRIMIX_SECRET` or `CORS_ORIGIN` is missing. The container runs with a
read-only root filesystem, a small `/tmp` tmpfs, all capabilities dropped, `no-new-privileges`,
`init: true` and `restart: unless-stopped`. It always listens on 3001 inside the container, so
`PORT` in `.env` is ignored; the host port is `GRIMIX_PUBLISH`.

### Docker Compose (local build)

[`docker-compose.build.yml`](./docker-compose.build.yml) adds a build from the checkout on top
(same `.env`, same hardening, local tag `grimix-server:local`):

```bash
cp packages/server/.env.example packages/server/.env   # set GRIMIX_SECRET and CORS_ORIGIN
docker compose -f packages/server/docker-compose.yml -f packages/server/docker-compose.build.yml up -d --build
docker compose -f packages/server/docker-compose.yml down
```

Run **one** container only (see "Single instance only" above). Docker sends `SIGTERM` on stop;
the server finishes open requests and exits within 10 seconds.

### Behind a reverse proxy

Put nginx, Caddy or Traefik in front for TLS, publish the port on localhost only
(`GRIMIX_PUBLISH=127.0.0.1:3001`) and set `TRUST_PROXY=true`, so the rate limit uses the client IP
from `X-Forwarded-For` (exactly one trusted hop). Use a number for chained proxies. Without a proxy
keep `TRUST_PROXY=false`, otherwise clients could fake their IP.

```nginx
location / {
  proxy_pass http://127.0.0.1:3001;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

## PM2

Build once, then let PM2 run the compiled `dist/server.js` with Node 24. Use **fork mode with a
single instance** – PM2 cluster mode (`-i`, `exec_mode: 'cluster'`) is **not supported**, because
challenges and tokens live in the memory of one process (no Redis yet).

```bash
pnpm install --frozen-lockfile
pnpm --filter @grimix/server... build
cp packages/server/.env.example packages/server/.env   # set GRIMIX_SECRET and CORS_ORIGIN

# either with the example ecosystem file (loads packages/server/.env via node --env-file)
pm2 start packages/server/ecosystem.config.cjs

# or directly
cd packages/server
pm2 start dist/server.js --name grimix-server --node-args="--env-file=.env"

pm2 save && pm2 startup   # restart on boot
```

See [`ecosystem.config.cjs`](./ecosystem.config.cjs). After `.env` changes run
`pm2 restart grimix-server`. Behind a reverse proxy set `TRUST_PROXY=true` as described above.

## Verifying a token from your website backend

The widget puts the token into a hidden form field. Your backend sends it to Grimix **once** and
only accepts the form if `success` is `true`. Never call `/verify` from the browser – the secret
must stay on your server.

```bash
curl -X POST https://grimix.example.com/api/verify \
  -H "Authorization: Bearer $GRIMIX_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"token":"<token from the form>"}'
# {"success":true,"steps":["smile","brows_up"],"solvedAt":"2026-12-18T12:00:03.000Z"}
# {"success":false,"reason":"used"}
```

```ts
async function verifyGrimix(token: string): Promise<boolean> {
  const res = await fetch('https://grimix.example.com/api/verify', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.GRIMIX_SECRET}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) throw new Error(`Grimix verify failed with HTTP ${res.status}`);
  const result = (await res.json()) as { success: boolean };
  return result.success;
}
```

`/verify` is not covered by the per-IP rate limit (it is called server to server and protected by
the secret).

## Privacy

The server does not log request bodies, headers or IP addresses. IPs exist only in the memory of
the rate limiter for one minute. `clientStats` sent by the widget are validated and then discarded.

## Tests

`pnpm test` in the repo root runs the Vitest + Supertest suite (`packages/server/test`). The app is
built by `createApp(config, deps)` so tests inject a manual clock and in-memory stores.
