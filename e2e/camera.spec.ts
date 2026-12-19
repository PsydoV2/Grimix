/**
 * Real camera path with Chromium's synthetic camera (`--use-fake-device-for-media-stream`, a
 * moving test pattern – no face or hand in it, so nothing gets solved). Checks that MediaPipe's
 * WASM and the model come from the page's own origin, the widget reaches a running state without
 * CSP violations or foreign requests, and `reset()` stops the camera tracks.
 */
import { expect, test } from '@playwright/test';
import { WEB_ORIGIN } from './env';
import { recordCspViolations, recordRequests, waitForWidget, widgetState } from './helpers';

test.use({
  permissions: ['camera'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

test('camera + MediaPipe load from own origin and the widget runs without CSP violations', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  const requests = recordRequests(context);
  const cspViolations = await recordCspViolations(page);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await waitForWidget(page);
  const widget = page.locator('grimix-captcha');
  await expect(widget).not.toHaveAttribute('driver', 'mock');

  const stats = page.evaluate(
    () =>
      new Promise<{ model: string; delegate: string; modelBytes: number; videoBytesSent: number }>(
        (resolve) => {
          document
            .querySelector('grimix-captcha')
            ?.addEventListener('grimix-stats', (e) => resolve((e as CustomEvent).detail), {
              once: true,
            });
        },
      ),
  );
  await widget.locator('button.start').click();
  await expect
    .poll(() => widgetState(page), { timeout: 60_000 })
    .toMatch(/^(instruction|holding|step-done)$/);

  const detail = await stats;
  expect(['face', 'hand']).toContain(detail.model);
  expect(['GPU', 'CPU']).toContain(detail.delegate);
  expect(detail.modelBytes).toBeGreaterThan(1_000_000);
  expect(detail.videoBytesSent).toBe(0);

  const model = requests.urls.find((u) =>
    /\/models\/(face_landmarker|gesture_recognizer)\.task$/.test(u),
  );
  const wasm = requests.urls.find((u) => /\/mediapipe\/wasm\/vision_wasm_.*\.wasm$/.test(u));
  expect(model && new URL(model).origin).toBe(WEB_ORIGIN);
  expect(wasm && new URL(wasm).origin).toBe(WEB_ORIGIN);

  // The camera is live while the challenge runs …
  const tracks = await widget.evaluateHandle((el) => {
    const stream = el.shadowRoot?.querySelector('video')?.srcObject as MediaStream | null;
    return stream ? stream.getTracks() : [];
  });
  const trackStates = () => tracks.evaluate((list) => list.map((t) => t.readyState));
  expect(await trackStates()).toEqual(['live']);

  // … and every track is stopped by reset().
  await widget.evaluate((el) => (el as unknown as { reset(): void }).reset());
  expect(await widgetState(page)).toBe('idle');
  expect(await trackStates()).toEqual(['ended']);
  expect(
    await widget.evaluate((el) => el.shadowRoot?.querySelector('video')?.srcObject ?? null),
  ).toBeNull();

  expect(requests.foreign()).toEqual([]);
  expect(await cspViolations()).toEqual([]);
  expect(errors).toEqual([]);
});
