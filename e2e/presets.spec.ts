import { expect, test } from '@playwright/test';
import { startApp } from './helpers';

test('memories: memorize, change, recall (D31)', async ({ page }) => {
  await startApp(page);
  await page.getByRole('tab', { name: 'Metronome' }).click();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-presets').click();
  await expect(page.getByTestId('presets-screen')).toBeVisible();
  await expect(page.getByTestId('presets-empty')).toBeVisible();
  await expect(page.getByTestId('preset-save')).toBeDisabled();
  await page.getByTestId('preset-name').fill('Slow');
  await page.getByTestId('preset-save').click();
  await expect(page.getByTestId('presets-list')).toContainText('Slow');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('presets-screen')).toHaveCount(0);

  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-presets').click();
  await page.locator('[data-testid^="preset-recall-"]').click();
  await expect(page.getByTestId('presets-screen')).toHaveCount(0);
  await expect(page.getByTestId('topbar-memory')).toHaveText('Memory: Slow');
  await expect(page.getByTestId('tool-panel')).toBeVisible();
});
