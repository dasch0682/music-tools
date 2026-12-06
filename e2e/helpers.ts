import { expect, type Page } from '@playwright/test';

/**
 * Settings are not persisted until T06 (#6), so every page load starts with the first-launch
 * language screens. Pass them with English as default and no additional language.
 */
export async function passFirstLaunch(page: Page) {
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await expect(page.getByTestId('launch-all')).toBeVisible();
}

export async function startApp(page: Page) {
  await page.goto('./');
  await passFirstLaunch(page);
}
