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
