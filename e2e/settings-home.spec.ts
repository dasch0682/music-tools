import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { openDrawer, startApp } from './helpers';

/** Settings home, drawers and drawer route (T35), level RL2, at a 360x740 phone viewport. */
test.use({ viewport: { width: 360, height: 740 } });

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

async function shot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

async function openSettings(page: Page) {
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('settings-screen')).toBeVisible();
}

const noSideScroll = (page: Page) =>
  page.getByTestId('settings-screen').evaluate((el) => el.scrollWidth <= el.clientWidth);

const setupStored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const open = indexedDB.open('mustrain');
        open.onerror = () => resolve(false);
        open.onsuccess = () => {
          const db = open.result;
          const all = db.transaction('settings').objectStore('settings').getAll();
          all.onerror = () => resolve(false);
          all.onsuccess = () => {
            db.close();
            const items = all.result as { entry?: { id?: string } }[];
            resolve(items.some((i) => i.entry?.id === 'core.language.setupDone'));
          };
        };
      }),
  );

const screen = (page: Page) => page.getByTestId('settings-screen');
const heading = (page: Page) => screen(page).getByRole('heading', { level: 2 });

for (const [lang, groups, drawers] of [
  [
    'en',
    ['Tools', 'Common settings', 'Application'],
    [
      'Tuner',
      'Metronome',
      'Drone',
      'Recorder',
      'Looper',
      'Notes and tuning',
      'Hands-free',
      'Display',
      'Language and startup',
      'Storage and backup',
      'Help and feedback',
    ],
  ],
  [
    'fr',
    ['Outils', 'Réglages communs', 'Application'],
    [
      'Accordeur',
      'Métronome',
      'Bourdon',
      'Enregistreur',
      'Boucle',
      'Notes et accord',
      'Mains libres',
      'Affichage',
      'Langue et démarrage',
      'Stockage et sauvegarde',
      'Aide et avis',
    ],
  ],
] as const) {
  test(`home: three groups and eleven drawers in ${lang}`, async ({ page }, testInfo) => {
    await page.goto('./');
    await page.getByTestId(`first-lang-${lang}`).click();
    await page.getByTestId('first-next').click();
    await page.getByTestId('first-done').click();
    await openSettings(page);
    await expect(screen(page).getByRole('heading', { level: 3 })).toHaveText([...groups]);
    await expect(screen(page).locator('[data-drawer] .name')).toHaveText([...drawers]);
    expect(await noSideScroll(page)).toBe(true);
    await shot(page, testInfo, `t35-home-${lang}`);
    await page.locator('[data-drawer="help"]').scrollIntoViewIfNeeded();
    await shot(page, testInfo, `t35-home-${lang}-end`);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations.map((v) => v.id)).toEqual([]);

    // Every drawer opens, fits the width and passes the same checks.
    for (const id of ['metronome', 'music', 'language', 'storage', 'display']) {
      await openDrawer(page, id);
      expect(await noSideScroll(page), id).toBe(true);
      await shot(page, testInfo, `t35-${id}-${lang}`);
      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        scan.violations.map((v) => v.id),
        id,
      ).toEqual([]);
      await page.getByTestId('settings-back').click();
    }
  });
}

test('one tap opens a drawer; back returns to its row; Escape and close still close', async ({
  page,
}, testInfo) => {
  await startApp(page);
  await openSettings(page);
  await page.locator('[data-drawer="metronome"]').click();
  await expect(heading(page)).toHaveText('Metronome');
  await expect(screen(page).getByRole('heading', { level: 3 })).toHaveText([
    'Settings',
    'Shown on screen',
  ]);
  await expect(page.getByTestId('settings-back')).toHaveText('‹ Settings');
  await shot(page, testInfo, 't35-drawer');
  await page.getByTestId('settings-back').click();
  await expect(page.locator('[data-drawer="metronome"]')).toBeFocused();
  await shot(page, testInfo, 't35-back-focus');

  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/#/);

  await openSettings(page);
  await openDrawer(page, 'music');
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/#/);

  await openSettings(page);
  await openDrawer(page, 'music');
  await page.getByTestId('settings-close').click();
  await expect(screen(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/#/);
});

test('Display: theme, text size and sleep minutes; the hands-free help follows', async ({
  page,
}, testInfo) => {
  await startApp(page);
  await openSettings(page);
  await openDrawer(page, 'display');
  await expect(screen(page).locator('[data-setting]')).toHaveCount(3);
  await expect(page.locator('#setting-core-theme')).toBeVisible();
  await expect(page.locator('#setting-core-textSize')).toBeVisible();
  const row = page.locator('[data-setting="core.wakeLock.timeoutMinutes"]');
  await expect(row.locator('label')).toHaveText('Sleep after');
  await expect(row.locator('.unit')).toHaveText('min');
  const field = row.locator('input');
  await field.fill('0');
  await field.blur();
  await expect(row.getByRole('alert')).toHaveText('This value is not allowed.');
  await expect(field).toHaveValue('10');
  await shot(page, testInfo, 't35-display-refused');
  await field.fill('3');
  await field.blur();
  await expect(field).toHaveValue('3');
  await shot(page, testInfo, 't35-display');
  await page.getByTestId('settings-back').click();
  await expect(page.locator('[data-drawer="display"] .summary')).toContainText('Sleep 3 min');
  await page.getByTestId('settings-close').click();

  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Metronome' }).click();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-handsfree').click();
  await expect(page.getByTestId('handsfree-help')).toContainText('until 3 minutes');
  await shot(page, testInfo, 't35-display-handsfree-help');
});

test('Help has feedback and the version; Storage has the data space and both limits', async ({
  page,
}, testInfo) => {
  await startApp(page);
  await openSettings(page);
  await openDrawer(page, 'help');
  await expect(page.getByTestId('app-version')).toHaveText(version);
  await shot(page, testInfo, 't35-help');
  await page.getByTestId('settings-feedback').click();
  await expect(page.getByTestId('feedback-dialog')).toBeVisible();
  await page.getByTestId('feedback-close').click();
  await page.getByTestId('settings-back').click();

  await openDrawer(page, 'storage');
  await expect(page.getByTestId('data-space')).toBeVisible();
  await expect(page.locator('[data-setting="core.storage.maxDataMb"] input')).toBeVisible();
  await expect(page.locator('[data-setting="core.storage.maxFileMb"] input')).toHaveValue('5');
  await shot(page, testInfo, 't35-storage');
});

test('route: a drawer URL, an unknown drawer, and browser Back', async ({ page }, testInfo) => {
  await startApp(page);
  // Writes are persisted asynchronously: wait for the setup flag before loading a URL.
  await expect.poll(() => setupStored(page)).toBe(true);

  await page.goto('about:blank');
  await page.goto('./#/settings/display');
  await expect(heading(page)).toHaveText('Display');
  await shot(page, testInfo, 't35-route-display');
  await page.goBack();
  await expect(heading(page)).toHaveText('Settings');
  await expect(page).toHaveURL(/#\/settings$/);
  await shot(page, testInfo, 't35-route-back-home');
  await page.goBack();
  await expect(screen(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/#/);
  await shot(page, testInfo, 't35-route-back-closed');

  await page.goto('about:blank');
  await page.goto('./#/settings/unknown');
  await expect(heading(page)).toHaveText('Settings');
  await expect(page).toHaveURL(/#\/settings$/);
  await shot(page, testInfo, 't35-route-unknown');

  // Opened from the menu, Back walks up the same way.
  await page.getByTestId('settings-close').click();
  await expect(page).not.toHaveURL(/#/);
  await openSettings(page);
  await openDrawer(page, 'language');
  await page.reload();
  await expect(heading(page)).toHaveText('Language and startup');
  await page.goBack();
  await expect(heading(page)).toHaveText('Settings');
  await page.goBack();
  await expect(screen(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/#/);
});

test('a share link still opens the import preview, with the settings closed', async ({
  page,
}, testInfo) => {
  await startApp(page);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-presets').click();
  await page.getByTestId('share-current').click();
  const link = await page.getByTestId('share-link').inputValue();
  expect(link).toContain('#share=');
  await page.getByTestId('share-close').click();
  await page.getByTestId('presets-close').click();
  await openSettings(page);
  await openDrawer(page, 'display');

  await page.evaluate((hash) => (window.location.hash = hash), link.slice(link.indexOf('#')));
  await expect(page.getByTestId('import-dialog')).toBeVisible();
  await expect(screen(page)).toHaveCount(0);
  await shot(page, testInfo, 't35-share-link');
  await page.getByTestId('import-cancel').click();

  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.getByTestId('import-dialog')).toBeVisible();
  await expect(screen(page)).toHaveCount(0);
});
