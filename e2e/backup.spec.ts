import { expect, test } from '@playwright/test';
import { startApp } from './helpers';

test('backup from one device restores on another, and the dialog warns about data loss', async ({
  page,
  browser,
}) => {
  // "Phone": Spanish as default language.
  await page.goto('./');
  await page.getByTestId('first-lang-es').click();
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await expect(page.getByTestId('launch-all')).toContainText('Todas las herramientas');

  await page.getByTestId('open-backup').click();
  await expect(page.getByTestId('backup-warning')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByTestId('backup-save').click();
  const file = await (await download).path();
  expect(file).toBeTruthy();

  // "Tablet": a fresh browser context with empty storage, English.
  const context = await browser.newContext();
  const tablet = await context.newPage();
  await startApp(tablet);
  await expect(tablet.getByTestId('launch-all')).toContainText('All tools');
  await tablet.getByTestId('open-backup').click();
  await expect(tablet.getByTestId('backup-warning')).toContainText('erases');
  await tablet.getByTestId('restore-file').setInputFiles(file);
  await expect(tablet.getByTestId('restore-info')).toBeVisible();
  await tablet.getByTestId('restore-confirm').click();
  await expect(tablet.getByTestId('restore-done')).toBeVisible();
  await tablet.getByTestId('restore-reload').click();
  await expect(tablet.getByTestId('launch-all')).toContainText('Todas las herramientas');
  await context.close();
});
