/** Copy-paste snippets for the Quickstart section (code is the same in both languages). */

export const HTML_SNIPPET = `<form action="/signup" method="post">
  <input type="email" name="email" required />
  <grimix-captcha api-url="https://grimix.example.com/api" lang="en"></grimix-captcha>
  <button type="submit">Sign up</button>
</form>

<!-- dist/ of @grimix/widget, models + WASM under assets-base (default "/") -->
<script src="/grimix/grimix-captcha.iife.js" defer></script>`;

export const REACT_SNIPPET = `'use client';
import { useEffect } from 'react';

// Copy @grimix/widget/dist to public/grimix/ (plus models + WASM to public/).
const WIDGET_URL = '/grimix/grimix-captcha.js';

export function SignupCaptcha() {
  useEffect(() => {
    // Client only. Loaded from your origin, not bundled: MediaPipe's
    // dynamic import() inside the widget is not bundler-friendly.
    void import(/* webpackIgnore: true */ /* turbopackIgnore: true */ WIDGET_URL);
  }, []);

  return (
    <grimix-captcha
      api-url={process.env.NEXT_PUBLIC_GRIMIX_API_URL}
      assets-base="/"
      lang="en"
    />
  );
}

// Your backend, never the browser:
// POST /api/verify  Authorization: Bearer $GRIMIX_SECRET  { "token": "…" }`;

export const DOCKER_SNIPPET = `# packages/server/docker-compose.yml (excerpt)
services:
  grimix-server:
    build:
      context: ../..
      dockerfile: packages/server/Dockerfile
    init: true
    restart: unless-stopped
    env_file: .env          # GRIMIX_SECRET, CORS_ORIGIN
    ports:
      - '\${GRIMIX_PUBLISH:-3001}:3001'
    read_only: true
    cap_drop: [ALL]

# then:
#   docker compose -f packages/server/docker-compose.yml up -d --build
#   curl http://localhost:3001/health`;
