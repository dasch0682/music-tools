import { expect, test } from '@playwright/test';
import { startApp } from './helpers';

async function onHarness(page: import('@playwright/test').Page) {
  await page.goto('e2e/harness/data.html');
  await page.waitForFunction(() => document.body.dataset.ready === 'yes');
}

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

  await page.getByTestId('open-menu').click();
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
  await tablet.getByTestId('open-menu').click();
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
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings-file').click();
  const download = page.waitForEvent('download');
  await page.getByTestId('sf-save').click();
  const file = await (await download).path();

  const context = await browser.newContext();
  const tablet = await context.newPage();
  await startApp(tablet);
  await tablet.getByTestId('open-menu').click();
  await tablet.getByTestId('open-settings-file').click();
  await tablet.getByTestId('sf-file').setInputFiles(file);
  await tablet.getByTestId('sf-apply').click();
  await expect(tablet.getByTestId('sf-done')).toBeVisible();
  await tablet.reload();
  await expect(tablet.getByTestId('launch-all')).toContainText('Todas las herramientas');
  await context.close();
});

test('restore adds only missing ids in a real browser, never deletes or replaces, keeps settings', async ({
  page,
  browser,
}) => {
  // "Phone": data in the app's real IndexedDB, then the data backup file from the app.
  await onHarness(page);
  await page.evaluate(async () => {
    const st = await window.harness.openStorage({ indexedDB });
    await st.put('takes', { id: 'take-phone' });
    await st.put('takes', { id: 'take-both', note: 'phone' } as never);
    await st.put('tracks', { id: 'track-phone' });
    await st.putData(new Blob(['phone audio'], { type: 'audio/webm' }));
    await st.whenSettled();
  });
  await page.goto('./');
  await page.getByTestId('first-lang-es').click();
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-backup').click();
  const download = page.waitForEvent('download');
  await page.getByTestId('backup-save').click();
  const file = await (await download).path();

  // "Tablet": its own data (one id shared with a different value) and English.
  const context = await browser.newContext();
  const tablet = await context.newPage();
  await onHarness(tablet);
  await tablet.evaluate(async () => {
    const st = await window.harness.openStorage({ indexedDB });
    await st.put('takes', { id: 'take-both', note: 'tablet' } as never);
    await st.put('takes', { id: 'take-tablet' });
    await st.putData(new Blob(['tablet audio'], { type: 'audio/webm' }));
    await st.whenSettled();
  });
  await startApp(tablet);
  await tablet.getByTestId('open-menu').click();
  await tablet.getByTestId('open-backup').click();
  await expect(tablet.getByTestId('backup-warning')).toContainText('erases');
  await tablet.getByTestId('restore-file').setInputFiles(file);
  await expect(tablet.getByTestId('restore-replace')).toContainText('only adds');
  await tablet.getByTestId('restore-confirm').click();
  await expect(tablet.getByTestId('restore-summary')).toContainText('1 already here');
  await tablet.getByTestId('restore-reload').click();
  await expect(tablet.getByTestId('launch-all')).toContainText('All tools');

  await onHarness(tablet);
  const after = await tablet.evaluate(async () => {
    const st = await window.harness.openStorage({ indexedDB });
    return {
      takes: (await st.list('takes')).map((i) => JSON.stringify(i)).sort(),
      tracks: (await st.list('tracks')).map((i) => i.id),
      audio: (await st.listData()).map((d) => d.size).sort(),
    };
  });
  expect(after.takes).toEqual([
    '{"id":"take-both","note":"tablet"}',
    '{"id":"take-phone"}',
    '{"id":"take-tablet"}',
  ]);
  expect(after.tracks).toEqual(['track-phone']);
  expect(after.audio).toEqual(['phone audio'.length, 'tablet audio'.length]);
  await context.close();
});

test('a data backup file from a newer format is refused with no way around it', async ({
  page,
}) => {
  await startApp(page);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-backup').click();
  const header = Buffer.from(JSON.stringify({ app: 'mustrain-backup', v: 999, items: {} }));
  const prefix = Buffer.alloc(12);
  prefix.write('MUSTBAK\n');
  prefix.writeUInt32BE(header.length, 8);
  await page.getByTestId('restore-file').setInputFiles({
    name: 'newer.mustrain-backup',
    mimeType: 'application/octet-stream',
    buffer: Buffer.concat([prefix, header]),
  });
  await expect(page.getByTestId('backup-error')).toContainText('newer version');
  await expect(page.getByTestId('restore-confirm')).toHaveCount(0);
  await expect(page.getByText(/at my own risk/i)).toHaveCount(0);
});
