import { expect, test } from '@playwright/test';
import { startApp } from './helpers';

test('the data backup warns about data loss, holds no settings, and restoring it never changes settings', async ({
  page,
  browser,
}) => {
  // "Phone": Spanish as default language (a setting).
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
  // Settings and presets are not parts of a data backup.
  await expect(tablet.getByTestId('restore-part-settings')).toHaveCount(0);
  await expect(tablet.getByTestId('restore-part-presets')).toHaveCount(0);
  await tablet.getByTestId('restore-confirm').click();
  await expect(tablet.getByTestId('restore-done')).toBeVisible();
  await tablet.getByTestId('restore-reload').click();
  // Still English: the data backup did not carry the language.
  await expect(tablet.getByTestId('launch-all')).toContainText('All tools');
  await context.close();
});

test('a settings file moves the language from phone to tablet (settings channel)', async ({
  page,
  browser,
}) => {
  await page.goto('./');
  await page.getByTestId('first-lang-es').click();
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await page.getByTestId('open-settings-file').click();
  const download = page.waitForEvent('download');
  await page.getByTestId('sf-save').click();
  const file = await (await download).path();

  const context = await browser.newContext();
  const tablet = await context.newPage();
  await startApp(tablet);
  await tablet.getByTestId('open-settings-file').click();
  await tablet.getByTestId('sf-file').setInputFiles(file);
  await tablet.getByTestId('sf-apply').click();
  await expect(tablet.getByTestId('sf-done')).toBeVisible();
  await tablet.reload();
  await expect(tablet.getByTestId('launch-all')).toContainText('Todas las herramientas');
  await context.close();
});
