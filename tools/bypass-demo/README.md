# @grimix/bypass-demo

> **Educational demo. Localhost only.** This script solves a Grimix challenge against **your own,
> locally running** Grimix backend – without a camera, a face or a hand. It exists to show, in
> about twenty lines of HTTP, why Grimix is a showcase and **not** a bot protection.

## What it shows

1. `POST /api/challenge` – the server picks, say, `smile → brows_up`.
2. The script waits a bit more than `max(MIN_SOLVE_MS, steps × holdMs)` (default 1500 ms vs.
   1000 ms per step), just like a human who is busy pulling faces.
3. `POST /api/complete` with plausible data: each pose "held" slightly longer than `holdMs`,
   completion times spread over the wait, and `clientStats` of a perfectly ordinary 30 fps GPU.
4. The server answers with a valid one-time token.
5. If `GRIMIX_SECRET` is set, the script also calls `POST /api/verify` like a website backend
   would and gets `success: true`. The secret is sent in the header, never printed.

## Why it works

Grimix recognises faces and gestures **in the browser**. That is the whole point: no image, no
video and no landmarks ever leave the device. The price is that the server only ever sees
challenge IDs, step IDs and timings – numbers any script can produce. The server has to trust the
browser.

What the server _does_ enforce still holds, and the demo respects it: every challenge and token is
short-lived and single-use, steps must match in order, each pose must be "held" `holdMs`, and
solving faster than `MIN_SOLVE_MS` (measured on the server clock) is rejected. That only makes a
bot wait ~2 seconds; it does not stop it.

## What a real system would need

- **Server-side cost for bots**, e.g. proof-of-work, so mass solving gets expensive.
- **Risk analysis** across requests (IP reputation, behaviour, rate patterns).
- **Device / browser attestation**, so the server can tell a real browser from a script.
- And a fallback that is at least as strong as the main challenge.

All of this is deliberately out of scope for this showcase.

## Run it

Build once and start a local server (any secret of 32+ characters, any free port):

```bash
pnpm install
pnpm build
GRIMIX_SECRET=<32+ chars> CORS_ORIGIN=http://localhost:3000 PORT=3001 node packages/server/dist/server.js
```

In a second terminal:

```bash
pnpm --filter @grimix/bypass-demo start -- --api http://localhost:3001/api
# optionally also verify the token like a website backend:
GRIMIX_SECRET=<same secret> pnpm --filter @grimix/bypass-demo start -- --api http://localhost:3001/api
```

Options: `--api <url>` (default `http://localhost:3001/api`), `--min-solve-ms <ms>` (default
`1500`, match the server's `MIN_SOLVE_MS`), `--help`.

### The localhost guard

The API URL is parsed with the WHATWG `URL` parser and only the hosts `localhost`, `127.0.0.1` and
`[::1]` are accepted; URLs with credentials (`http://localhost@evil.com`) or non-HTTP schemes are
refused too. Anything else prints an explanation and exits with code 1. There is **no flag or
environment variable to override this** – the guard is checked again inside every exported
function, not just in the CLI.

```text
$ pnpm --filter @grimix/bypass-demo start -- --api https://example.com/api
Refusing to run: Host "example.com" is not this machine. ...
```

## Tests

`pnpm test` (from the repo root) runs `test/guard.test.ts` (allowed and blocked URLs, including
`localhost.evil.com`, `127.0.0.1.nip.io` and userinfo tricks) and `test/demo.test.ts`, which
starts the real server in-process on `127.0.0.1` with its default `MIN_SOLVE_MS` and checks that
the script gets a token that `/verify` accepts.

## For the main README

**Honest limit: the server has to trust the browser.** Grimix recognises your face or gesture
entirely on your device, so the server only ever receives challenge IDs, step IDs and timings –
never an image. The flip side is that a script can ask for a challenge, wait two seconds and
report the "right" poses without any camera; `tools/bypass-demo/` does exactly that against your
own local backend (it refuses any host other than localhost). Challenges and tokens are still
short-lived, single-use and time-checked, but that only slows a bot down. A real bot protection
would additionally need server-side cost such as proof-of-work, risk analysis or device
attestation – which is why Grimix is a showcase, not a captcha you should rely on.
