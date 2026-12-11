import { expect, test } from '@playwright/test';
import { startApp } from './helpers';

test('app loads under /music-tools/', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startApp(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Music Training');
  expect(errors).toEqual([]);
});
