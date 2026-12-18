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

## WP8 – Bypass-Demo

- **Localhost guard:** the API URL is parsed with the WHATWG `URL` parser; only the hostnames `localhost`, `127.0.0.1` and `[::1]` are allowed (so `127.1` passes because the parser normalises it, `localhost.` with a trailing dot, `0.0.0.0` and other loopback addresses are refused). URLs with userinfo and non-http(s) schemes are refused too. No override flag; the guard runs inside `solveChallenge` and `verifyToken`, not only in the CLI.
- **Runs via `tsx`:** `start` runs `tsx src/cli.ts` (tsx is already in the lockfile via the server); `build` still compiles with `tsc` so `pnpm build` type-checks the package. `@grimix/shared` must be built first (it is, by `pnpm build`).
- **Wait time:** `max(MIN_SOLVE_MS, steps × holdMs) + 250 ms`; `--min-solve-ms` (default 1500, like the server) lets it match a server with a different setting. Fake `heldMs` is `holdMs + 0–119 ms`, `completedAtMs` is spread evenly over the wait, `clientStats` are a fixed 30 fps / 12 ms / GPU.
- **Integration test uses the server's real defaults:** the in-process server keeps `MIN_SOLVE_MS=1500` instead of a low value, so the test proves the demo passes the real timing check (costs ~2 s per solve). Vitest aliases `@grimix/server` and `@grimix/shared` to their sources, so tests need no build.
- **`--` separator:** pnpm forwards `--` literally to the script, so the CLI drops it before `parseArgs`.
- **`types: ["node"]`** in the package tsconfigs, because the package has no `@types/*` dependency that would pull Node types in transitively (the server gets them via `@types/express`).
