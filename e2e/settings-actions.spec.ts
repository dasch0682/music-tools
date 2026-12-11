import { expect, test, type Page, type TestInfo } from '@playwright/test';

/**
 * Direct links from messages to settings (T44), level RL2, at a 360x740 phone viewport: the route
 * `#/settings/<drawer>/<settingId>` and the action buttons of the messages. Screenshots are
 * attached as evidence.
 */
test.use({
  viewport: { width: 360, height: 740 },
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  },
  permissions: ['microphone'],
});

type Lang = 'en' | 'fr';

async function shot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

async function start(page: Page, lang: Lang) {
  await page.goto('./');
  await page.getByTestId(`first-lang-${lang}`).click();
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await expect(page.getByTestId('launch-all')).toBeVisible();
  // Writes are persisted asynchronously: wait for the setup flag before loading a URL.
  await expect
    .poll(() =>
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
      ),
    )
    .toBe(true);
}

const heading = (page: Page) =>
  page.getByTestId('settings-screen').getByRole('heading', { level: 2 });
const row = (page: Page, id: string) => page.locator(`[data-setting="${id}"]`);

async function expectTargeted(page: Page, id: string) {
  const target = row(page, id);
  await expect(target).toHaveAttribute('data-target', 'true');
  await expect(target).toBeInViewport();
  await expect(target.locator('input, select').first()).toBeFocused();
  // Not by colour only: the row's frame is thicker than the other rows' frame.
  const widths = await page.evaluate((rowId) => {
    const width = (el: Element | null) =>
      el ? parseFloat(getComputedStyle(el).borderTopWidth) : 0;
    const others = [...document.querySelectorAll('[data-setting]')].filter(
      (el) => (el as HTMLElement).dataset.setting !== rowId,
    );
    return {
      target: width(document.querySelector(`[data-setting="${rowId}"]`)),
      other: Math.max(0, ...others.map(width)),
    };
  }, id);
  expect(widths.target).toBeGreaterThan(widths.other);
}

for (const lang of ['en', 'fr'] as const) {
  const drawer = lang === 'fr' ? 'Affichage' : 'Display';

  test(`route to one setting: the row is in view, highlighted and focused (${lang})`, async ({
    page,
  }, testInfo) => {
    await start(page, lang);
    await page.goto('about:blank');
    await page.goto('./#/settings/display/core.wakeLock.timeoutMinutes');
    await expect(heading(page)).toHaveText(drawer);
    await expectTargeted(page, 'core.wakeLock.timeoutMinutes');
    await shot(page, testInfo, `t44-route-sleep-${lang}`);
  });
}

test('route to an entry: Settings file is in view and focused; one more tap opens its dialog', async ({
  page,
}, testInfo) => {
  await start(page, 'fr');
  await page.goto('about:blank');
  await page.goto('./#/settings/storage/settingsFile');
  await expect(heading(page)).toHaveText('Fichier et historique des réglages');
  const entry = page.getByTestId('open-settings-file');
  await expect(entry).toHaveText(/Fichier de réglages/);
  await expect(entry).toBeInViewport();
  await expect(entry).toBeFocused();
  await shot(page, testInfo, 't44-route-settings-file');
  await entry.click();
  await expect(page.getByTestId('sf-dialog')).toBeVisible();
});

test('an unknown id, or a setting not shown at this scope, opens the drawer only', async ({
  page,
}) => {
  await start(page, 'en');
  await page.goto('about:blank');
  await page.goto('./#/settings/storage/no.such.setting');
  await expect(heading(page)).toHaveText('Settings file and history');
  await expect(page.locator('[data-target]')).toHaveCount(0);
  // The Tuner's own transposition is not shown at "Whole app" scope.
  await page.goto('about:blank');
  await page.goto('./#/settings/tuner/core.music.transposition');
  await expect(heading(page)).toHaveText('Tuner');
  await page.getByTestId('scope-app').check();
  await expect(row(page, 'core.music.transposition')).toHaveCount(0);
  await expect(page.locator('[data-target]')).toHaveCount(0);
});
