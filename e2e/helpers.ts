import { expect, type BrowserContext, type Page } from '@playwright/test';
import { API_ORIGIN, API_URL, E2E_SECRET, WEB_ORIGIN } from './env';

/** Origins the page may talk to: its own and the Grimix API. Everything else is a privacy bug. */
export const ALLOWED_ORIGINS: ReadonlySet<string> = new Set([WEB_ORIGIN, API_ORIGIN]);

/**
 * Records every network request of the context (page, workers, prefetches). `data:` and
 * `blob:` URLs never leave the browser and are ignored.
 */
export function recordRequests(context: BrowserContext): { urls: string[]; foreign(): string[] } {
  const urls: string[] = [];
  context.on('request', (request) => urls.push(request.url()));
  return {
    urls,
    foreign: () =>
      urls.filter((url) => {
        const { protocol, origin } = new URL(url);
        if (protocol === 'data:' || protocol === 'blob:') return false;
        return !ALLOWED_ORIGINS.has(origin);
      }),
  };
}

/** Collects CSP violations reported in the page (`securitypolicyviolation` events). */
export async function recordCspViolations(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const list: string[] = [];
    (window as unknown as { __cspViolations: string[] }).__cspViolations = list;
    document.addEventListener('securitypolicyviolation', (event) => {
      list.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  return () =>
    page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations);
}

/** Waits until <grimix-captcha> is defined (the page imports it after hydration). */
export async function waitForWidget(page: Page): Promise<void> {
  await page.waitForFunction(() => customElements.get('grimix-captcha') !== undefined);
}

export function widgetState(page: Page): Promise<string> {
  return page
    .locator('grimix-captcha')
    .evaluate((el) => (el as unknown as { state: string }).state);
}

/** Server-to-server call of the website backend: `POST /api/verify` with the secret. */
export async function verifyToken(
  token: string,
  secret: string = E2E_SECRET,
): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`${API_URL}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
    body: JSON.stringify({ token }),
  });
  return { status: response.status, body: await response.json() };
}

/** Solves the current captcha with the keyboard (mock) driver: click Start, then hold Space. */
export async function solveWithKeyboard(page: Page): Promise<void> {
  const widget = page.locator('grimix-captcha');
  await expect(widget.locator('button.start')).toBeVisible();
  await widget.locator('button.start').click();
  await holdSpaceUntilSolved(page);
}

/** Waits for the first instruction, then holds Space ("the requested pose") until success. */
export async function holdSpaceUntilSolved(page: Page): Promise<void> {
  await expect.poll(() => widgetState(page), { timeout: 15_000 }).toBe('instruction');
  // Drop focus from any button (Space must not activate one), then hold "the requested pose".
  await page.evaluate(() => {
    const host = document.querySelector('grimix-captcha');
    (host?.shadowRoot?.activeElement as HTMLElement | null)?.blur();
    (document.activeElement as HTMLElement | null)?.blur();
  });
  await page.keyboard.down('Space');
  try {
    await expect.poll(() => widgetState(page), { timeout: 20_000 }).toBe('success');
  } finally {
    await page.keyboard.up('Space');
  }
}
