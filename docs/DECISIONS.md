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
