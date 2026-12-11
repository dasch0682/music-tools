import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { openDrawer, passFirstLaunch } from './helpers';

/** Scope selector in the settings drawers (T36, SPEC §13 D25), level RL2, at 360x740. */
test.use({ viewport: { width: 360, height: 740 } });

async function shot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage: true });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

const screen = (page: Page) => page.getByTestId('settings-screen');

async function start(page: Page, lang: 'en' | 'fr' = 'en') {
  await page.goto('./');
  if (lang === 'en') return passFirstLaunch(page);
  await page.getByTestId('first-lang-fr').click();
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await expect(page.getByTestId('launch-all')).toBeVisible();
}

/** Save preset "X" from All tools with the Tuner, Metronome and Drone, and open it. */
async function openPresetX(page: Page) {
  await page.getByTestId('launch-all').click();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-presets').click();
  await page.getByTestId('preset-name').fill('X');
  for (const tool of ['recorder', 'looper']) {
    await page.getByTestId(`preset-tool-${tool}`).uncheck();
  }
  await page.getByTestId('preset-save').click();
  await expect(page.getByTestId('presets-list')).toContainText('X');
  await page.getByTestId('presets-close').click();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('app-menu').getByRole('button', { name: 'X', exact: true }).click();
  await expect(page.getByTestId('tool-panel')).toBeVisible();
}

async function openSettings(page: Page) {
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await expect(screen(page)).toBeVisible();
}

async function setA4(page: Page, hz: number) {
  const field = page.locator('[data-setting="core.music.a4"] input');
  await field.fill(String(hz));
  await field.blur();
  await expect(field).toHaveValue(String(hz));
}

async function closeSettings(page: Page) {
  await page.getByTestId('settings-close').click();
  await expect(screen(page)).toHaveCount(0);
}

async function tab(page: Page, name: string) {
  await page.getByRole('tab', { name }).click();
}

/** A4 seen by the Drone, the Metronome's mini drone and the Tuner (default note A3). */
async function expectA4(page: Page, drone: string, tuner: number) {
  await tab(page, 'Drone');
  await expect(page.getByTestId('drone-frequency')).toHaveText(`A3 · ${drone} Hz`);
  await tab(page, 'Metronome');
  await page.getByTestId('advanced-open').click();
  await expect(page.getByTestId('mini-drone-target')).toHaveText(`A3 · ${drone} Hz`);
  await page.getByTestId('advanced-close').click();
  await tab(page, 'Tuner');
  await page.getByTestId('advanced-open').click();
  await expect(page.getByTestId('tuner-a4')).toHaveValue(String(tuner));
  await page.getByTestId('advanced-close').click();
}

test('A4 in the Drone drawer at Preset X: Drone and mini drone; the Tuner keeps its own (D21)', async ({
  page,
}, testInfo) => {
  await start(page);
  await openPresetX(page);
  await expectA4(page, '220.0', 440);

  await openSettings(page);
  await openDrawer(page, 'drone');
  await expect(page.getByTestId('scope-preset')).toBeChecked();
  await setA4(page, 445);
  await shot(page, testInfo, 't36-drone-a4-preset');
  await closeSettings(page);
  await expectA4(page, '222.5', 440);
  await shot(page, testInfo, 't36-tuner-keeps-a4');

  await openSettings(page);
  await openDrawer(page, 'tuner');
  await expect(page.getByTestId('scope-preset')).toBeChecked();
  await setA4(page, 442);
  await shot(page, testInfo, 't36-tuner-a4-preset');
  await closeSettings(page);
  await expectA4(page, '222.5', 442);
  await shot(page, testInfo, 't36-drone-keeps-a4');
});

for (const [lang, name, labels, appWide] of [
  ['en', 'Change the values of', ['Whole app', 'Preset X'], 'Applies to the whole app'],
  ['fr', 'Modifier les valeurs de', ['Toute l’app', 'Préréglage X'], 'S’applique à toute l’app'],
] as const) {
  test(`selector: named radiogroup, arrow keys, 44px choices (${lang})`, async ({
    page,
  }, testInfo) => {
    await start(page, lang);
    await openPresetX(page);
    await openSettings(page);
    await openDrawer(page, 'tuner');
    const group = screen(page).getByRole('radiogroup', { name });
    await expect(group).toBeVisible();
    const radios = group.getByRole('radio');
    await expect(radios).toHaveCount(2);
    for (const [i, label] of labels.entries()) {
      await expect(group.locator('label').nth(i)).toHaveText(label);
    }
    await expect(page.getByTestId('scope-preset')).toBeChecked();
    await expect(page.getByTestId('drawer-music')).toBeVisible();
    await shot(page, testInfo, `t36-tuner-preset-${lang}`);

    for (const box of await group.locator('label').all()) {
      const size = await box.boundingBox();
      expect(size?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(size?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    // Arrow keys move the choice (native radio group).
    await page.getByTestId('scope-preset').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('scope-app')).toBeChecked();
    await expect(page.getByTestId('scope-app')).toBeFocused();
    await expect(page.getByTestId('drawer-music')).toHaveCount(0);
    await expect(page.getByTestId('settings-link-music')).toBeVisible();
    await shot(page, testInfo, `t36-tuner-app-${lang}`);
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('scope-preset')).toBeChecked();

    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(scan.violations.map((v) => v.id)).toEqual([]);

    await page.getByTestId('settings-back').click();
    await openDrawer(page, 'display');
    await expect(screen(page).getByRole('radiogroup', { name })).toBeVisible();
    await expect(page.getByTestId('scope-preset')).toBeChecked();
    const sleep = page.locator('[data-setting="core.wakeLock.timeoutMinutes"]');
    await expect(sleep.getByTestId('setting-app-wide')).toHaveText(appWide);
    await expect(
      page.locator('[data-setting="core.theme"] [data-testid="setting-app-wide"]'),
    ).toHaveCount(0);
    await shot(page, testInfo, `t36-display-${lang}`);
    const display = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(display.violations.map((v) => v.id)).toEqual([]);

    // App-only drawers: no selector, "Applies to the whole app".
    for (const id of ['language', 'storage', 'help']) {
      await page.getByTestId('settings-back').click();
      await openDrawer(page, id);
      await expect(screen(page).getByRole('radiogroup')).toHaveCount(0);
      await expect(page.getByTestId('settings-app-wide')).toHaveText(appWide);
      await shot(page, testInfo, `t36-${id}-${lang}`);
    }
  });
}
