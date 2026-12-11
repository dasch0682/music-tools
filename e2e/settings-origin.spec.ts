import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { openDrawer, passFirstLaunch } from './helpers';

/** Where a value comes from, "Revert to" and "Use everywhere" (T39, SPEC §5), level RL2, 360x740. */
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

const row = (page: Page) => page.locator('[data-setting="tuner.sensitivity"]');

async function changeSensitivity(page: Page, value: number) {
  const field = row(page).locator('input[type="number"]');
  await field.fill(String(value));
  await field.blur();
  await expect(field).toHaveValue(String(value));
}

for (const [lang, texts] of [
  [
    'en',
    {
      marker: 'Changed here',
      fallback: 'Own value of Tuner in X. Otherwise: 50 (original value).',
      revert: 'Revert to 50 (original value)',
      everywhere: 'Use 70 everywhere…',
      confirm: 'Use 70 everywhere?',
    },
  ],
  [
    'fr',
    {
      marker: 'Modifié ici',
      fallback: 'Valeur propre à l’outil Accordeur dans X. Sinon : 50 (réglage d’origine).',
      revert: 'Revenir à 50 (réglage d’origine)',
      everywhere: 'Utiliser 70 partout…',
      confirm: 'Utiliser 70 partout ?',
    },
  ],
] as const) {
  test(`Tuner drawer at Preset X: marker, fallback line, both actions, confirmation (${lang})`, async ({
    page,
  }, testInfo) => {
    await start(page, lang);
    await openPresetX(page);
    await openSettings(page);
    await openDrawer(page, 'tuner');
    await expect(page.getByTestId('scope-preset')).toBeChecked();
    await expect(row(page).getByTestId('setting-marker')).toHaveCount(0);
    await expect(row(page).getByTestId('setting-source')).toHaveCount(0);

    await changeSensitivity(page, 70);
    await expect(row(page).getByTestId('setting-marker')).toHaveText(texts.marker);
    await expect(row(page).getByTestId('setting-fallback')).toHaveText(texts.fallback);
    await expect(row(page).getByTestId('setting-reset')).toHaveText(texts.revert);
    await expect(row(page).getByTestId('setting-set-for-all')).toHaveText(texts.everywhere);
    await shot(page, testInfo, `t39-marker-actions-${lang}`);

    await row(page).getByTestId('setting-set-for-all').click();
    await expect(page.getByTestId('settings-confirm')).toContainText(texts.confirm);
    await shot(page, testInfo, `t39-confirm-${lang}`);
    await page.getByTestId('confirm-cancel').click();
    await expect(page.getByTestId('settings-confirm')).toHaveCount(0);
    await expect(row(page).getByTestId('setting-marker')).toBeVisible();

    await row(page).getByTestId('setting-reset').click();
    await expect(row(page).getByTestId('setting-marker')).toHaveCount(0);
    await expect(row(page).locator('input[type="number"]')).toHaveValue('50');
  });
}

test('the confirmation is keyboard-usable: focus in, Escape cancels, focus returns', async ({
  page,
}) => {
  await start(page);
  await openPresetX(page);
  await openSettings(page);
  await openDrawer(page, 'tuner');
  await changeSensitivity(page, 70);
  const action = row(page).getByTestId('setting-set-for-all');
  await action.focus();
  await page.keyboard.press('Enter');
  const confirm = page.getByTestId('settings-confirm');
  await expect(confirm).toBeVisible();
  await expect(confirm.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  await expect(screen(page)).toBeVisible();
  await expect(action).toBeFocused();
});
