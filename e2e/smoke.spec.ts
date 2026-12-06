import { expect, test } from '@playwright/test';

test('app loads under /mustrain/', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Music Training');
  expect(errors).toEqual([]);
});
