/** Copy-paste snippets for the Quickstart section (code is the same in both languages). */

export type SnippetId = 'html' | 'react' | 'verify' | 'docker';

export interface Snippet {
  id: SnippetId;
  /** Shiki language id. */
  lang: 'html' | 'tsx' | 'ts' | 'yaml';
  /** File name shown above the code. */
  file: string;
  code: string;
}

const HTML_SNIPPET = `<form action="/signup" method="post">
  <input type="email" name="email" required />
  <grimix-captcha api-url="https://grimix.example.com/api" lang="en"></grimix-captcha>
  <button type="submit">Sign up</button>
</form>

<!-- dist/ of @grimix/widget, models + WASM under assets-base (default "/") -->
<script src="/grimix/grimix-captcha.iife.js" defer></script>`;

const REACT_SNIPPET = `'use client';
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
}`;

const VERIFY_SNIPPET = `// On your server, never in the browser: the secret must stay private.
export async function verifyGrimix(token: string): Promise<boolean> {
  const res = await fetch('https://grimix.example.com/api/verify', {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${process.env.GRIMIX_SECRET}\`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) throw new Error(\`Grimix verify failed: HTTP \${res.status}\`);
  const result = (await res.json()) as { success: boolean; reason?: string };
  return result.success; // single-use: a second call answers { success: false, reason: 'used' }
}`;

const DOCKER_SNIPPET = `# docker-compose.yml (excerpt): ready to use, settings come from .env
services:
  grimix-server:
    image: ghcr.io/psydov2/grimix:\${GRIMIX_VERSION:-latest}
    init: true
    restart: unless-stopped
    env_file: .env # GRIMIX_SECRET, CORS_ORIGIN, GRIMIX_PUBLISH
    ports:
      - '\${GRIMIX_PUBLISH:-3001}:3001'
    read_only: true
    cap_drop: [ALL]

# curl -fsSLO https://raw.githubusercontent.com/PsydoV2/Grimix/main/packages/server/docker-compose.yml
# docker compose up -d && curl http://localhost:3001/health`;

export const SNIPPETS: readonly Snippet[] = [
  { id: 'html', lang: 'html', file: 'signup.html', code: HTML_SNIPPET },
  { id: 'react', lang: 'tsx', file: 'SignupCaptcha.tsx', code: REACT_SNIPPET },
  { id: 'verify', lang: 'ts', file: 'verify-grimix.ts', code: VERIFY_SNIPPET },
  { id: 'docker', lang: 'yaml', file: 'docker-compose.yml', code: DOCKER_SNIPPET },
];
