import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { openDrawer } from './helpers';

/** Labels, hints and units in the settings drawers (T40), level RL2, at a 360x740 phone. */
test.use({ viewport: { width: 360, height: 740 } });

async function shot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage: true });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

const screen = (page: Page) => page.getByTestId('settings-screen');

async function start(page: Page, lang: 'en' | 'fr') {
  await page.goto('./');
  await page.getByTestId(`first-lang-${lang}`).click();
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await expect(page.getByTestId('launch-all')).toBeVisible();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await expect(screen(page)).toBeVisible();
}

const noSideScroll = (page: Page) =>
  screen(page).evaluate((el) => el.scrollWidth <= el.clientWidth);

const INTRO = {
  en: 'Untick to simplify the screen. It is only hidden.',
  fr: 'Décochez pour simplifier l’écran. C’est seulement masqué.',
};

for (const lang of ['en', 'fr'] as const) {
  test(`tool drawers: intro sentence, hint under each switch, no side scroll in ${lang}`, async ({
    page,
  }, testInfo) => {
    await start(page, lang);
    for (const [drawer, switches] of [
      ['tuner', 4],
      ['metronome', 3],
    ] as const) {
      await openDrawer(page, drawer);
      const features = page.getByTestId('drawer-features');
      await expect(features.getByTestId('settings-visibility-intro')).toHaveText(INTRO[lang]);
      await expect(features.locator('[data-setting]')).toHaveCount(switches);
      await expect(features.getByTestId('setting-hint')).toHaveCount(switches);
      await features.scrollIntoViewIfNeeded();
      await shot(page, testInfo, `t40-${drawer}-${lang}`);
      expect(await noSideScroll(page)).toBe(true);
      await page.getByTestId('settings-back').click();
    }
  });
}

test('FR tuner drawer: sensitivity hint and instrument tuning label', async ({ page }) => {
  await start(page, 'fr');
  await openDrawer(page, 'tuner');
  const own = page.getByTestId('drawer-own');
  await expect(
    own.locator('[data-setting="tuner.sensitivity"] [data-testid="setting-hint"]'),
  ).toHaveText('Plus haut pour un instrument doux. Plus bas dans un lieu bruyant.');
  await expect(own.locator('[data-setting="tuner.tuning"] label')).toHaveText(
    "Accord de l'instrument",
  );
  await expect(page.getByTestId('drawer-features')).toContainText('Cents et fréquence');
});

test('units sit next to the fields and temperament is not listed', async ({ page }, testInfo) => {
  await start(page, 'en');
  const unit = (id: string) => page.locator(`[data-setting="${id}"] .unit`);
  await openDrawer(page, 'metronome');
  await expect(unit('metronome.tempo')).toHaveText('BPM');
  await expect(unit('metronome.swing')).toHaveText('%');
  await expect(page.locator('[data-setting="metronome.tempo"] label')).toHaveText(
    'Metronome tempo',
  );
  await page.getByTestId('settings-back').click();
  await openDrawer(page, 'drone');
  await expect(unit('drone.fadeIn')).toHaveText('s');
  await expect(page.locator('[data-setting="core.music.temperament"]')).toHaveCount(0);
  await page.getByTestId('settings-back').click();
  await openDrawer(page, 'music');
  await expect(unit('core.music.a4')).toHaveText('Hz');
  await expect(page.locator('[data-setting="core.music.temperament"]')).toHaveCount(0);
  await shot(page, testInfo, 't40-music-en');
  await page.getByTestId('settings-back').click();
  await openDrawer(page, 'display');
  await expect(unit('core.wakeLock.timeoutMinutes')).toHaveText('min');
  await page.getByTestId('settings-back').click();
  await openDrawer(page, 'storage');
  await expect(unit('core.storage.maxDataMb')).toHaveText('MB');
  expect(await noSideScroll(page)).toBe(true);
});
