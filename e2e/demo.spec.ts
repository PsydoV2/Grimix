/**
 * End-to-end: static landing page (apps/web/out) + real backend (packages/server) on localhost.
 * The keyboard (mock) driver performs the poses; everything else – /challenge, /complete,
 * form value, /verify – is the production path.
 */
import { expect, test } from '@playwright/test';
import {
  holdSpaceUntilSolved,
  recordCspViolations,
  recordRequests,
  solveWithKeyboard,
  verifyToken,
  waitForWidget,
  widgetState,
} from './helpers';

test.describe('landing page demo with the keyboard driver', () => {
  test('solves a challenge, puts the token into the form and /verify accepts it once', async ({
    page,
    context,
  }) => {
    const requests = recordRequests(context);
    const cspViolations = await recordCspViolations(page);
    const completeResponse = page.waitForResponse(
      (r) => r.url().endsWith('/api/complete') && r.request().method() === 'POST',
    );

    await page.goto('/?mock');
    await waitForWidget(page);
    const widget = page.locator('grimix-captcha');
    await expect(widget).toHaveAttribute('driver', 'mock');

    // Before solving, the form is invalid and the token field is empty.
    const form = page.locator('form.signup');
    expect(await form.evaluate((f: HTMLFormElement) => f.checkValidity())).toBe(false);
    expect(
      await form.evaluate((f: HTMLFormElement) => new FormData(f).get('grimix-token')),
    ).toBeNull();

    await solveWithKeyboard(page);

    const complete = await completeResponse;
    expect(complete.status()).toBe(200);
    // Privacy: /complete carries only IDs, hold times and the optional stats – nothing visual.
    const sent = complete.request().postDataJSON() as {
      steps: Record<string, unknown>[];
      clientStats?: Record<string, unknown>;
    };
    expect(Object.keys(sent).sort()).toEqual(
      ['challengeId', 'clientStats', 'steps'].filter((k) => k in sent),
    );
    for (const step of sent.steps) {
      expect(Object.keys(step).sort()).toEqual(['completedAtMs', 'heldMs', 'id']);
    }
    if (sent.clientStats) {
      expect(Object.keys(sent.clientStats).sort()).toEqual(['delegate', 'fps', 'inferenceMs']);
    }
    const { token } = (await complete.json()) as { token: string };
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/); // 32 random bytes, base64url

    // The token is the form value (ElementInternals) and the form is valid now.
    expect(await form.evaluate((f: HTMLFormElement) => new FormData(f).get('grimix-token'))).toBe(
      token,
    );
    expect(await form.evaluate((f: HTMLFormElement) => f.checkValidity())).toBe(true);
    expect(await widget.evaluate((el) => (el as unknown as { token: string }).token)).toBe(token);

    // Submitting the demo form shows what a website backend would receive.
    await page.getByRole('button', { name: /sign up/i }).click();
    await expect(page.getByTestId('grimix-token')).toHaveText(token);

    // The website backend verifies the token with the secret: success once, then "used".
    const first = await verifyToken(token);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ success: true });
    const replay = await verifyToken(token);
    expect(replay.status).toBe(200);
    expect(replay.body).toEqual({ success: false, reason: 'used' });

    // A wrong secret is rejected outright.
    const wrongSecret = await verifyToken(token, 'x'.repeat(40));
    expect(wrongSecret.status).toBe(401);

    // Privacy: only the page's own origin and the API were contacted.
    expect(requests.foreign()).toEqual([]);
    expect(requests.urls.some((u) => u.endsWith('/api/challenge'))).toBe(true);
    expect(await cspViolations()).toEqual([]);
  });

  test('blocks the native form submit while no token is present', async ({ page }) => {
    await page.goto('/?mock');
    await waitForWidget(page);
    await page.evaluate(() => {
      const w = window as unknown as { __submits: number };
      w.__submits = 0;
      document.querySelector('form.signup')?.addEventListener('submit', () => w.__submits++);
    });
    await page.getByRole('button', { name: /sign up/i }).click();
    // Constraint validation (ElementInternals.setValidity) stops the submit before the event.
    expect(await page.evaluate(() => (window as unknown as { __submits: number }).__submits)).toBe(
      0,
    );
    const message = await page
      .locator('grimix-captcha')
      .evaluate((el) => (el as unknown as { validationMessage: string }).validationMessage);
    expect(message.length).toBeGreaterThan(0);
    await expect(page.getByTestId('grimix-token')).toHaveCount(0);
  });

  test('"No camera?" in the widget fires the fallback and the keyboard demo still solves', async ({
    page,
  }) => {
    await page.goto('/');
    await waitForWidget(page);
    const fallback = page
      .locator('grimix-captcha')
      .evaluate(
        (el) =>
          new Promise<string>((resolve) =>
            el.addEventListener(
              'grimix-fallback',
              (e) => resolve((e as CustomEvent<{ reason: string }>).detail.reason),
              { once: true },
            ),
          ),
      );
    await page.locator('grimix-captcha').locator('button.alt').click();
    expect(await fallback).toBe('user-choice');
    expect(await widgetState(page)).toBe('fallback');

    await page.getByRole('button', { name: 'Try the keyboard demo instead' }).click();
    await expect(page.locator('grimix-captcha')).toHaveAttribute('driver', 'mock');
    await holdSpaceUntilSolved(page);
    await expect(page.getByText('Token received. The form can be sent now.')).toBeVisible();
  });
});
