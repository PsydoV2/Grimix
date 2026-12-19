/**
 * Privacy check (concept: "Teststrategie"): every request the page makes while loading,
 * scrolling through all sections and solving a challenge must go to the page's own origin or
 * the Grimix API. Requests to any other origin are aborted and fail the test.
 */
import { expect, test } from '@playwright/test';
import { ALLOWED_ORIGINS, recordRequests, solveWithKeyboard, waitForWidget } from './helpers';

test('no request leaves the own origin and the API during load and a full solve', async ({
  page,
  context,
}) => {
  const requests = recordRequests(context);
  // Never let a foreign request through, even if the assertion below would catch it.
  await context.route(
    (url) => url.protocol.startsWith('http') && !ALLOWED_ORIGINS.has(url.origin),
    (route) => route.abort('blockedbyclient'),
  );

  await page.goto('/?mock');
  await waitForWidget(page);
  // Scroll through every section so lazily loaded content (if any) is requested too.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => window.scrollTo(0, 0));

  await solveWithKeyboard(page);
  await page.waitForLoadState('networkidle');

  expect(requests.urls.length).toBeGreaterThan(5);
  expect(requests.foreign()).toEqual([]);
});
