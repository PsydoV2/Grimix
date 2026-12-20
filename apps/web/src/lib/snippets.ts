/**
 * Copy-paste snippets for the Quickstart section, in setup order (code is the same in both
 * languages; the explanations live in messages.ts under `quick.steps`).
 */

export type SnippetId = 'server' | 'files' | 'html' | 'react' | 'verify';

export interface Snippet {
  id: SnippetId;
  /** Shiki language id. */
  lang: 'bash' | 'html' | 'tsx' | 'ts';
  /** File name or place shown above the code. */
  file: string;
  code: string;
}

const SERVER_SNIPPET = `# On your server: only Docker needed – no checkout, no Node.
mkdir -p /opt/grimix && cd /opt/grimix
curl -fsSLO https://raw.githubusercontent.com/PsydoV2/Grimix/main/packages/server/docker-compose.yml

# .env next to it – the only file you configure. Generates a random secret.
cat > .env <<EOF
GRIMIX_SECRET=$(openssl rand -hex 32)
# Origin of the page with the form (scheme + host, no path, no trailing slash)
CORS_ORIGIN=https://www.example.com
# Only reachable through your HTTPS reverse proxy
GRIMIX_PUBLISH=127.0.0.1:3001
TRUST_PROXY=true
EOF

docker compose up -d
curl http://127.0.0.1:3001/health   # {"status":"ok",...}

# HTTPS: point a subdomain at 127.0.0.1:3001, e.g. with Caddy:
#   grimix-api.example.com { reverse_proxy 127.0.0.1:3001 }
# Your API URL is then https://grimix-api.example.com/api`;

const FILES_SNIPPET = `# On your dev machine (Node 24 + pnpm): build the widget once.
git clone https://github.com/PsydoV2/Grimix.git && cd Grimix
corepack enable && pnpm install && pnpm build

# Copy three folders into the web root of your website:
cp -r apps/web/public/grimix apps/web/public/models apps/web/public/mediapipe /var/www/example.com/

# /var/www/example.com/
# ├── grimix/            the widget: grimix-captcha.js + chunks/ (keep together)
# ├── models/            face_landmarker.task, gesture_recognizer.task
# ├── mediapipe/wasm/    MediaPipe runtime (.js + .wasm)
# └── index.html, …      your pages, as before`;

const HTML_SNIPPET = `<form action="/signup" method="post">
  <input type="email" name="email" required />

  <grimix-captcha api-url="https://grimix-api.example.com/api"></grimix-captcha>

  <button type="submit">Sign up</button>
</form>

<!-- the widget from step 2; models + WASM are found under / (attribute assets-base) -->
<script type="module" src="/grimix/grimix-captcha.js"></script>`;

const REACT_SNIPPET = `'use client';
import { useEffect } from 'react';

// grimix/, models/ and mediapipe/ from step 2 go into public/.
const WIDGET_URL = '/grimix/grimix-captcha.js';

export function SignupCaptcha() {
  useEffect(() => {
    // Client only. Loaded from your origin, not bundled: MediaPipe's
    // dynamic import() inside the widget is not bundler-friendly.
    void import(/* webpackIgnore: true */ /* turbopackIgnore: true */ WIDGET_URL);
  }, []);

  // Inside your <form>, like any other input.
  return <grimix-captcha api-url="https://grimix-api.example.com/api" />;
}`;

const VERIFY_SNIPPET = `// In your form handler on the server – never in the browser.
// GRIMIX_SECRET: the same value as in /opt/grimix/.env (step 1).
app.post('/signup', async (req, res) => {
  const check = await fetch('https://grimix-api.example.com/api/verify', {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${process.env.GRIMIX_SECRET}\`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ token: req.body['grimix-token'] }),
  });
  const { success } = (await check.json()) as { success?: boolean };
  if (!success) return res.status(400).send('Captcha not solved'); // missing, expired or used

  // … sign the user up as usual
});`;

export const SNIPPETS: readonly Snippet[] = [
  { id: 'server', lang: 'bash', file: 'server: /opt/grimix', code: SERVER_SNIPPET },
  { id: 'files', lang: 'bash', file: 'dev machine → web root', code: FILES_SNIPPET },
  { id: 'html', lang: 'html', file: 'signup.html', code: HTML_SNIPPET },
  { id: 'react', lang: 'tsx', file: 'SignupCaptcha.tsx', code: REACT_SNIPPET },
  { id: 'verify', lang: 'ts', file: 'server.ts', code: VERIFY_SNIPPET },
];
