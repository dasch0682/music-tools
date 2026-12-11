import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';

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
  const drawer = lang === 'fr' ? 'Stockage et sauvegarde' : 'Storage and backup';

  test(`route to one setting: the limit row is in view, highlighted and focused (${lang})`, async ({
    page,
  }, testInfo) => {
    await start(page, lang);
    await page.goto('about:blank');
    await page.goto('./#/settings/storage/core.storage.maxDataMb');
    await expect(heading(page)).toHaveText(drawer);
    await expectTargeted(page, 'core.storage.maxDataMb');
    await shot(page, testInfo, `t44-route-limit-${lang}`);
  });
}

test('route to an entry: Settings file is in view and focused; one more tap opens its dialog', async ({
  page,
}, testInfo) => {
  await start(page, 'fr');
  await page.goto('about:blank');
  await page.goto('./#/settings/storage/settingsFile');
  await expect(heading(page)).toHaveText('Stockage et sauvegarde');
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
  await expect(heading(page)).toHaveText('Storage and backup');
  await expect(page.locator('[data-target]')).toHaveCount(0);
  // The Tuner's own transposition is not shown at "Whole app" scope.
  await page.goto('about:blank');
  await page.goto('./#/settings/tuner/core.music.transposition');
  await expect(heading(page)).toHaveText('Tuner');
  await page.getByTestId('scope-app').check();
  await expect(row(page, 'core.music.transposition')).toHaveCount(0);
  await expect(page.locator('[data-target]')).toHaveCount(0);
});

/** Fill the data space (1 MB limit) through the harness page, then open the app again. */
async function fillDataSpace(page: Page) {
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await page.locator('[data-drawer="storage"]').click();
  const space = row(page, 'core.storage.maxDataMb').locator('input');
  await space.fill('1');
  await space.press('Enter');
  await space.blur();
  await page.reload();
  await expect(row(page, 'core.storage.maxDataMb').locator('input')).toHaveValue('1');
  await page.goto('e2e/harness/data.html');
  await page.waitForFunction(() => document.body.dataset.ready === 'yes');
  await page.evaluate(async () => {
    const st = await window.harness.openStorage({ indexedDB, name: 'mustrain', now: Date.now });
    await st.finalId(await st.putData(new Blob([new Uint8Array(1_300_000).fill(7)])));
    await st.whenSettled();
  });
  await page.goto('./');
}

for (const lang of ['en', 'fr'] as const) {
  const names =
    lang === 'fr'
      ? { raise: /Augmenter la limite/, recorder: 'Enregistreur', drawer: 'Stockage et sauvegarde' }
      : { raise: /Raise the limit/, recorder: 'Recorder', drawer: 'Storage and backup' };

  test(`Recorder at the data space limit: the message links to the limit row and back (${lang})`, async ({
    page,
  }, testInfo) => {
    await start(page, lang);
    await fillDataSpace(page);
    await page.getByTestId('launch-all').click();
    await page.getByRole('tab', { name: names.recorder }).click();
    await expect(page.getByTestId('recorder-blocked')).toBeVisible();
    const action = page.getByRole('link', { name: names.raise });
    await expect(action).toBeVisible();
    await shot(page, testInfo, `t44-recorder-blocked-${lang}`);
    await action.click();
    await expect(heading(page)).toHaveText(names.drawer);
    await expectTargeted(page, 'core.storage.maxDataMb');
    await shot(page, testInfo, `t44-recorder-limit-row-${lang}`);
    await page.getByTestId('settings-close').click();
    await expect(page.getByTestId('settings-screen')).toHaveCount(0);
    await expect(page.getByTestId('recorder-blocked')).toBeVisible();
    await expect(page.getByTestId('recorder-blocked-limit')).toBeFocused();
    await shot(page, testInfo, `t44-recorder-back-${lang}`);
  });
}

test('after removing a take, "Free up space" opens the cleanup helper in one tap', async ({
  page,
}, testInfo) => {
  await start(page, 'en');
  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Recorder' }).click();
  await page.getByTestId('recorder-toggle').click();
  await expect(page.getByTestId('recorder-status')).toContainText('Recording');
  await page.waitForTimeout(1500);
  await page.getByTestId('recorder-toggle').click();
  await expect(page.getByTestId('recorder-take')).toHaveCount(1);
  await page.getByTestId('recorder-take').click();
  await page.getByTestId('recorder-delete').click();
  await page.getByTestId('recorder-delete-yes').click();
  await expect(page.getByTestId('recorder-notice')).toContainText('Take removed');
  await shot(page, testInfo, 't44-removed-notice');
  await page.getByTestId('recorder-notice-action').click();
  await expect(page.getByTestId('cleanup-helper')).toBeVisible();
  await shot(page, testInfo, 't44-cleanup-opened');
});

test('Tuner hint, Drone hint and the tap zone text open the right settings', async ({
  page,
}, testInfo) => {
  await start(page, 'en');
  await page.getByTestId('launch-all').click();

  // Tuner: Advanced settings → the Tuner drawer at its own transposition row.
  await page.getByRole('tab', { name: 'Tuner' }).click();
  await page.getByTestId('advanced-open').click();
  await page.getByTestId('tuner-advanced-action').click();
  await expect(heading(page)).toHaveText('Tuner');
  await expectTargeted(page, 'core.music.transposition');
  await expect(page.getByTestId('settings-scope')).toContainText('All tools');
  await shot(page, testInfo, 't44-tuner-transposition');
  await page.getByTestId('settings-close').click();
  await expect(page.getByTestId('tuner-advanced-action')).toBeFocused();
  await page.getByTestId('advanced-close').click();

  // Drone: the reference hint → Notes and tuning.
  await page.getByRole('tab', { name: 'Drone' }).click();
  await page.getByTestId('more').locator('summary').click();
  await page.getByTestId('drone-reference-action').click();
  await expect(heading(page)).toHaveText('Notes and tuning');
  await shot(page, testInfo, 't44-drone-notes');
  await page.getByTestId('settings-close').click();

  // Hands-free help: "Off." → Hands-free at the tap zone row.
  await page.getByRole('tab', { name: 'Metronome' }).click();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-handsfree').click();
  await expect(page.getByTestId('handsfree-tapzone')).toHaveText('Off.');
  await page.getByTestId('handsfree-tapzone-action').click();
  await expect(heading(page)).toHaveText('Hands-free');
  await expectTargeted(page, 'core.handsfree.tapZone');
  await shot(page, testInfo, 't44-handsfree-tapzone');
});

test('every action is at least 44x44 px and its name says where it leads', async ({
  page,
}, testInfo) => {
  await start(page, 'en');
  await page.getByTestId('launch-all').click();
  const size = async (target: Locator) => {
    const box = await target.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  };
  await page.getByRole('tab', { name: 'Tuner' }).click();
  await page.getByTestId('advanced-open').click();
  const tuner = page.getByRole('link', { name: /^Change transposition/ });
  await expect(tuner).toHaveAccessibleName(/Tuner/);
  await size(tuner);
  await page.getByTestId('advanced-close').click();
  await page.getByRole('tab', { name: 'Drone' }).click();
  await page.getByTestId('more').locator('summary').click();
  const drone = page.getByRole('link', { name: /^Notes and tuning/ });
  await expect(drone).toHaveAccessibleName(/Notes and tuning settings/);
  await size(drone);
  await page.getByRole('tab', { name: 'Metronome' }).click();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-handsfree').click();
  for (const link of await page.getByRole('link', { name: /^Hands-free settings/ }).all())
    await size(link);
  await expect(page.getByTestId('handsfree-tapzone-action')).toHaveAccessibleName(
    /^Tap zone setting.*Hands-free/,
  );
  await size(page.getByTestId('handsfree-tapzone-action'));
  await shot(page, testInfo, 't44-action-sizes');
});
