/** Mobile-first check from the concept: the landing page fits a 360 px wide phone screen. */
import { expect, test } from '@playwright/test';
import { holdSpaceUntilSolved, waitForWidget } from './helpers';

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

test('no horizontal overflow at 360 px, before and after a solve', async ({ page }) => {
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  await page.goto('/?mock');
  await waitForWidget(page);
  expect(await overflow()).toBe(0);

  await page.locator('grimix-captcha').locator('button.start').tap();
  await holdSpaceUntilSolved(page);
  expect(await overflow()).toBe(0);
});
