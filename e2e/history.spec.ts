import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { startApp } from './helpers';

const ES = 'Todas las herramientas';
const FR = 'Tous les outils';
const EN = 'All tools';
/** Current settings schema version (`SETTINGS_SCHEMA_VERSION` in src/core/schema/version.ts). */
const SCHEMA = 9;

async function chooseLanguage(page: Page, code: 'es' | 'fr') {
  await page.goto('./');
  await page.getByTestId(`first-lang-${code}`).click();
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await expect(page.getByTestId('launch-all')).toBeVisible();
}

/** A settings file made by another "device" (fresh browser context) in the given language. */
async function settingsFileFrom(
  browser: Browser,
  info: TestInfo,
  code: 'es' | 'fr',
): Promise<string> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await chooseLanguage(page, code);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings-file').click();
  const download = page.waitForEvent('download');
  await page.getByTestId('sf-save').click();
  const path = info.outputPath(`settings-${code}.mustrain-settings.json`);
  await (await download).saveAs(path);
  await context.close();
  return path;
}

const openFileDialog = async (page: Page) => {
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings-file').click();
  await expect(page.getByTestId('sf-dialog')).toBeVisible();
};
const openManager = async (page: Page) => {
  await openFileDialog(page);
  await page.getByTestId('sf-history').click();
  await expect(page.getByTestId('hm-dialog')).toBeVisible();
};
/** Choose a file and wait for its preview (or refusal). */
const chooseFile = async (page: Page, path: string) =>
  page.getByTestId('sf-file').setInputFiles(path);

test('the settings file holds settings and presets only, with both versions', async ({
  page,
}, info) => {
  await startApp(page);
  await openFileDialog(page);
  await expect(page.getByTestId('sf-scope')).toContainText('never holds recordings');
  const download = page.waitForEvent('download');
  await page.getByTestId('sf-save').click();
  const path = info.outputPath('mine.mustrain-settings.json');
  const dl = await download;
  expect(dl.suggestedFilename()).toMatch(
    /^mustrain-settings-\d{4}-\d{2}-\d{2}\.mustrain-settings\.json$/,
  );
  await dl.saveAs(path);
  const file = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
  expect(file).toMatchObject({ app: 'mustrain-settings', schemaVersion: SCHEMA });
  expect(typeof file.appVersion).toBe('string');
  expect(Object.keys(file).sort()).toEqual(
    ['app', 'appVersion', 'createdAt', 'entries', 'format', 'presets', 'schemaVersion'].sort(),
  );
  // The language chosen at first launch is a setting and travels with the file.
  expect(JSON.stringify(file.entries)).toContain('core.language');
});

test('Accept as is moves settings between devices at once; Undo brings the old ones back', async ({
  page,
  browser,
}, info) => {
  const spanish = await settingsFileFrom(browser, info, 'es');
  await startApp(page);
  await expect(page.getByTestId('launch-all')).toContainText(EN);

  await openFileDialog(page);
  await chooseFile(page, spanish);
  await expect(page.getByTestId('sf-versions')).toBeVisible();
  await expect(page.getByTestId('sf-notices')).toHaveCount(0);
  await page.getByTestId('sf-choice-accept').check();
  await page.getByTestId('sf-apply').click();
  // The language changes at once, so only test ids are used from here.
  await expect(page.getByTestId('sf-done')).toBeVisible();
  await page.getByTestId('sf-close').click();
  // Live: no reload needed.
  await expect(page.getByTestId('launch-all')).toContainText(ES);

  // The change is stored: it survives a reload.
  await page.reload();
  await expect(page.getByTestId('launch-all')).toContainText(ES);

  // Undo stays available after the reload, until the next "Accept as is".
  await openFileDialog(page);
  await page.getByTestId('sf-undo').click();
  await expect(page.getByTestId('sf-done')).toBeVisible();
  await page.getByTestId('sf-close').click();
  await expect(page.getByTestId('launch-all')).toContainText(EN);

  // No named entry was made by "Accept as is"; the safety snapshots are listed.
  await openManager(page);
  await expect(page.getByTestId('hm-named-empty')).toBeVisible();
  await expect(page.locator('[data-testid="hm-item"][data-kind="safety"]')).toHaveCount(2);
});

test('Keep in history makes a named entry that survives a reload; going back takes a safety snapshot; edit and delete work', async ({
  page,
  browser,
}, info) => {
  const spanish = await settingsFileFrom(browser, info, 'es');
  const french = await settingsFileFrom(browser, info, 'fr');
  await startApp(page);

  await openFileDialog(page);
  await chooseFile(page, spanish);
  await page.getByTestId('sf-choice-keep').check();
  await page.getByTestId('sf-name').fill('Teacher setup');
  await page.getByTestId('sf-comment').fill('from Anna');
  await page.getByTestId('sf-apply').click();
  await expect(page.getByTestId('sf-done')).toBeVisible();
  await page.getByTestId('sf-close').click();
  await expect(page.getByTestId('launch-all')).toContainText(ES);

  // Replace it with French, accepted as is: the named entry stays.
  await openFileDialog(page);
  await chooseFile(page, french);
  await page.getByTestId('sf-choice-accept').check();
  await page.getByTestId('sf-apply').click();
  await expect(page.getByTestId('sf-done')).toBeVisible();
  await page.getByTestId('sf-close').click();
  await expect(page.getByTestId('launch-all')).toContainText(FR);

  await page.reload();
  await expect(page.getByTestId('launch-all')).toContainText(FR);
  await openManager(page);
  const named = page.locator('[data-testid="hm-item"][data-kind="named"]');
  await expect(named).toHaveCount(1);
  await expect(named).toContainText('Teacher setup');
  await expect(named).toContainText('from Anna');
  await expect(page.getByTestId('hm-meta').first()).toContainText(`v${SCHEMA}`);
  const snapshotsBefore = await page.locator('[data-testid="hm-item"][data-kind="safety"]').count();

  // Go back to it: a safety snapshot of the French state is taken first.
  await named.getByTestId('hm-back').click();
  await expect(page.getByTestId('hm-went')).toBeVisible();
  await expect(page.locator('[data-testid="hm-item"][data-kind="safety"]')).toHaveCount(
    snapshotsBefore + 1,
  );
  await page.getByTestId('hm-close').click();
  await page.getByTestId('sf-close').click();
  await expect(page.getByTestId('launch-all')).toContainText(ES);

  // The newest safety snapshot holds the French state: go back to it.
  await openManager(page);
  await page
    .locator('[data-testid="hm-item"][data-kind="safety"]')
    .first()
    .getByTestId('hm-back')
    .click();
  await expect(page.getByTestId('hm-went')).toBeVisible();
  await page.getByTestId('hm-close').click();
  await page.getByTestId('sf-close').click();
  await expect(page.getByTestId('launch-all')).toContainText(FR);

  // Edit the name and comment.
  await openManager(page);
  await named.getByTestId('hm-edit').click();
  await page.getByTestId('hm-edit-name').fill('Spanish lessons');
  await page.getByTestId('hm-edit-comment').fill('');
  await page.getByTestId('hm-edit-save').click();
  await expect(named).toContainText('Spanish lessons');
  await expect(named).not.toContainText('from Anna');

  // Delete it (with a confirmation); the current settings do not change.
  await named.getByTestId('hm-delete').click();
  await page.getByTestId('hm-delete-confirm').click();
  await expect(page.getByTestId('hm-named-empty')).toBeVisible();
  await page.getByTestId('hm-close').click();
  await page.getByTestId('sf-close').click();
  await expect(page.getByTestId('launch-all')).toContainText(FR);

  // Everything above was stored: after a reload the entry is still gone, the snapshots remain.
  await page.reload();
  await openManager(page);
  await expect(page.getByTestId('hm-named-empty')).toBeVisible();
  expect(await page.locator('[data-testid="hm-item"][data-kind="safety"]').count()).toBeGreaterThan(
    0,
  );
});

test('an older file is upgraded with a notice; a newer one is refused until "Load anyway"', async ({
  page,
}, info) => {
  await startApp(page);
  const base = {
    app: 'mustrain-settings',
    format: 1,
    appVersion: '0.0.1',
    createdAt: '2026-01-01T00:00:00.000Z',
    presets: [],
  };
  // A file replaces the settings, so it carries the first-launch flag too (else the language
  // screens would show again).
  const entries = [
    { id: 'core.language', level: 'app', scope: {}, value: 'es' },
    { id: 'core.language.setupDone', level: 'app', scope: {}, value: true },
  ];
  const older = info.outputPath('older.json');
  writeFileSync(older, JSON.stringify({ ...base, schemaVersion: 0, entries }));
  const newer = info.outputPath('newer.json');
  writeFileSync(
    newer,
    JSON.stringify({
      ...base,
      schemaVersion: 99,
      appVersion: '99.0.0',
      entries: [...entries, { id: 'future.setting', level: 'app', scope: {}, value: true }],
    }),
  );

  await openFileDialog(page);
  await chooseFile(page, older);
  await expect(page.getByTestId('sf-notices')).toContainText(`Upgraded from v0 to v${SCHEMA}`);
  await page.getByTestId('sf-apply').click();
  await expect(page.getByTestId('sf-done')).toBeVisible();
  await expect(page.getByTestId('launch-all')).toContainText(ES);

  // Back to English through undo, then try the newer file.
  await page.getByTestId('sf-undo').click();
  await expect(page.getByTestId('launch-all')).toContainText(EN);
  await chooseFile(page, newer);
  await expect(page.getByTestId('sf-refused')).toContainText('newer version');
  await expect(page.getByTestId('sf-apply')).toHaveCount(0);
  await expect(page.getByTestId('launch-all')).toContainText(EN);
  await page.getByTestId('sf-load-anyway').click();
  await expect(page.getByTestId('sf-notices')).toContainText('Made by a newer version');
  await expect(page.getByTestId('sf-notices')).toContainText(
    '1 settings this app does not know were ignored',
  );
  await page.getByTestId('sf-apply').click();
  await expect(page.getByTestId('sf-done')).toBeVisible();
  await expect(page.getByTestId('launch-all')).toContainText(ES);
});

test('a file that is not a settings file changes nothing', async ({ page }, info) => {
  await startApp(page);
  const bad = info.outputPath('bad.json');
  writeFileSync(bad, '{"hello":"world"}');
  await openFileDialog(page);
  await chooseFile(page, bad);
  await expect(page.getByTestId('sf-error')).toContainText('not a Music Training settings file');
  await expect(page.getByTestId('sf-apply')).toHaveCount(0);
  await page.getByTestId('sf-history').click();
  await expect(page.getByTestId('hm-safety-empty')).toBeVisible();
});

test('only the last 10 safety snapshots are kept', async ({ page, browser }, info) => {
  const spanish = await settingsFileFrom(browser, info, 'es');
  await startApp(page);
  await openFileDialog(page);
  for (let i = 0; i < 12; i++) {
    await chooseFile(page, spanish);
    await page.getByTestId('sf-choice-accept').check();
    await page.getByTestId('sf-apply').click();
    await expect(page.getByTestId('sf-done')).toBeVisible();
  }
  await page.getByTestId('sf-history').click();
  await expect(page.locator('[data-testid="hm-item"][data-kind="safety"]')).toHaveCount(10);
  await page.reload();
  await openManager(page);
  await expect(page.locator('[data-testid="hm-item"][data-kind="safety"]')).toHaveCount(10);
});
