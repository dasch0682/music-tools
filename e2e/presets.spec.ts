import { expect, test } from '@playwright/test';
import { startApp } from './helpers';

test('the preset manager opens from the top bar and has no presets at first', async ({ page }) => {
  await startApp(page);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-presets').click();
  await expect(page.getByTestId('presets-screen')).toBeVisible();
  await expect(page.getByTestId('presets-empty')).toBeVisible();
  // No tools are registered yet (they arrive with their own tickets): nothing can be saved.
  await expect(page.getByTestId('preset-save')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('presets-screen')).toHaveCount(0);
});
