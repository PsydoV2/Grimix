# @grimix/web

The Grimix landing page with the live demo: Next.js App Router, built as a **static export**
(`out/`), so any static web server can host it. No analytics, no cookies, no third-party requests.

## Develop

```bash
pnpm install
pnpm build                       # builds shared/vision/widget (the page needs the widget's dist/)
# terminal 1 – backend, allowing the dev origin
GRIMIX_SECRET=<32+ chars> CORS_ORIGIN=http://localhost:3000 pnpm --filter @grimix/server start
# terminal 2 – the page on http://localhost:3000
pnpm --filter @grimix/web dev
```

`predev` / `prebuild` run two copy steps into `public/` (all gitignored):

- `packages/vision/scripts/fetch-assets.mjs public` → `public/mediapipe/wasm/` (from
  node_modules) and `public/models/*.task` (downloaded once, then cached).
- `scripts/copy-widget.mjs` → `public/grimix/` (the built `@grimix/widget` ESM entry + chunks).
  The page imports the widget at runtime from `/grimix/grimix-captcha.js` inside `useEffect`
  instead of bundling it (see `docs/DECISIONS.md`, WP4).

Without a camera: add `?mock` to the URL or choose **Keyboard** under **Demo options** (hold Space for the requested
pose). The camera works on `localhost` or HTTPS only.

## Build

```bash
pnpm --filter @grimix/web build   # or `pnpm build` in the repo root
```

`next build` writes `out/`, then two post-build steps run:

- `scripts/csp-hashes.mjs out` replaces the `'unsafe-inline'` placeholder in the CSP `<meta>`
  with SHA-256 hashes of Next's inline scripts and moves the tag to the top of `<head>`.
- `scripts/report-size.mjs out` prints the first-load JS of the index page (gzip) and fails above
  200 KB.

## Environment

| Variable                     | Default                     | Meaning                                                         |
| ---------------------------- | --------------------------- | --------------------------------------------------------------- |
| `NEXT_PUBLIC_GRIMIX_API_URL` | `http://localhost:3001/api` | Grimix API base URL, **inlined at build time** (also in the CSP) |
| `NEXT_PUBLIC_SITE_URL`       | `http://localhost:3000`     | Public origin of the page, used for absolute Open Graph image URLs |

The server must allow the page's origin: `CORS_ORIGIN=http://localhost:3000` locally, or e.g.
`CORS_ORIGIN=https://grimix.example.com` in production. Rebuild the page after changing the API
URL.

## Serve `out/`

`out/` is plain files (HTML, JS, CSS, fonts, WASM, models). Any static server works:

```bash
npx serve out -l 3000                 # or: pnpm --filter @grimix/web start
python -m http.server 3000 -d out
```

nginx:

```nginx
server {
  listen 443 ssl;
  server_name grimix.example.com;
  root /var/www/grimix/out;
  location / { try_files $uri $uri.html $uri/ =404; }
  location /models/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
  location /_next/static/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
}
```

With PM2, serve the folder with its built-in static server:
`pm2 serve out 3000 --name grimix-web`. Put TLS in front (camera access needs HTTPS outside
`localhost`). If your server can send headers, also send the CSP as an HTTP header (the `<meta>`
cannot express `frame-ancestors`), e.g. copy it from `out/index.html`.

## Tests

`pnpm test` in the root runs `test/*.test.ts` (i18n parity, language storage, formatting, CSP and
the hash post-processing). The browser E2E (Playwright with `?mock`) belongs to WP7.
