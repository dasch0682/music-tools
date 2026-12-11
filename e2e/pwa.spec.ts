import { expect, test } from '@playwright/test';
import { passFirstLaunch } from './helpers';

test('manifest is linked and served', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBe('/music-tools/manifest.webmanifest');
  const res = await request.get('/music-tools/manifest.webmanifest');
  const manifest = await res.json();
  expect(manifest.scope).toBe('/music-tools/');
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
});

test('works with the network off after the first load', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The worker claims the page on activation; reload so the page is controlled.
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await passFirstLaunch(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Music Training');
  await expect(page.getByTestId('launch-all')).toBeVisible();
});
