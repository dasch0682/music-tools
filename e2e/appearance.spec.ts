import { expect, test } from '@playwright/test';
import { openDrawer, startApp } from './helpers';

test('theme and text size change from the settings menu and survive a reload', async ({ page }) => {
  await startApp(page);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await openDrawer(page, 'display');
  await page.locator('#setting-core-theme').selectOption({ label: 'Dark' });
  await page.locator('#setting-core-textSize').selectOption({ label: 'Large' });
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveCSS('font-size', '20px');
  await page.getByTestId('settings-close').click();
  await expect(page).not.toHaveURL(/#/);

  await page.reload();
  await expect(page.getByTestId('launch-all')).toBeVisible();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveCSS('font-size', '20px');
});
