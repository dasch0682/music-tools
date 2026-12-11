import { expect, type Page } from '@playwright/test';

/**
 * Each test starts with empty storage, so the first load shows the first-launch language
 * screens. Pass them with English as default and no additional language.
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

/** Open the shown tool's Advanced settings panel (T34). */
export async function openAdvanced(page: Page) {
  await page.getByTestId('advanced-open').click();
  await expect(page.getByTestId('advanced-panel')).toBeVisible();
}

export async function closeAdvanced(page: Page) {
  await page.getByTestId('advanced-close').click();
  await expect(page.getByTestId('advanced-panel')).toBeHidden();
}

/** In the open settings: from the home into a drawer (T35). */
export async function openDrawer(page: Page, id: string) {
  await page.locator(`[data-drawer="${id}"]`).click();
  await expect(page.getByTestId('settings-back')).toBeVisible();
}
