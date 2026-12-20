/**
 * Copy-paste snippets for the Quickstart section, in setup order (code is the same in both
 * languages; the explanations live in messages.ts under `quick.steps`).
 *
 * The form snippets show the planned npm package `@grimix/widget` (marked "coming soon" on the
 * page via `npm: true`); until it is published, the README describes the self-hosted setup.
 */

export type SnippetId = 'server' | 'html' | 'react' | 'verify';

export interface Snippet {
  id: SnippetId;
  /** Shiki language id. */
  lang: 'bash' | 'html' | 'tsx' | 'ts';
  /** File name or place shown above the code. */
  file: string;
  /** Uses the npm package, which is not published yet: shows the "coming soon" badge. */
  npm?: boolean;
  code: string;
}

const SERVER_SNIPPET = `# On your server, in an empty folder – only Docker needed
curl -fsSLO https://raw.githubusercontent.com/PsydoV2/Grimix/main/packages/server/docker-compose.yml
curl -fsSL -o .env https://raw.githubusercontent.com/PsydoV2/Grimix/main/packages/server/.env.example

# Fill in .env: GRIMIX_SECRET (random, 32+ characters, e.g. openssl rand -hex 32)
# and CORS_ORIGIN (your website, e.g. https://www.example.com). Everything else is optional.

docker compose up -d`;

const HTML_SNIPPET = `<!-- npm install @grimix/widget  –  then once in your JS: import '@grimix/widget'; -->

<form action="/signup" method="post">
  <input type="email" name="email" required />

  <grimix-captcha api-url="https://grimix-api.example.com/api"></grimix-captcha>

  <button type="submit">Sign up</button>
</form>`;

const REACT_SNIPPET = `// npm install @grimix/widget
import { GrimixCaptcha } from '@grimix/widget/react';

export function SignupForm() {
  return (
    <form action="/signup" method="post">
      <input type="email" name="email" required />

      <GrimixCaptcha apiUrl="https://grimix-api.example.com/api" />

      <button type="submit">Sign up</button>
    </form>
  );
}`;

const VERIFY_SNIPPET = `// In your form handler on the server – never in the browser.
// GRIMIX_SECRET: the same value as in the .env from step 1.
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
  { id: 'server', lang: 'bash', file: 'server', code: SERVER_SNIPPET },
  { id: 'html', lang: 'html', file: 'signup.html', npm: true, code: HTML_SNIPPET },
  { id: 'react', lang: 'tsx', file: 'SignupForm.tsx', npm: true, code: REACT_SNIPPET },
  { id: 'verify', lang: 'ts', file: 'server.ts', code: VERIFY_SNIPPET },
];
