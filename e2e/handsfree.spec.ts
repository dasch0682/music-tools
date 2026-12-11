import { expect, test, type Page, type TestInfo } from '@playwright/test';

/**
 * Hands-free on every device (T42, SPEC §13 D28), level RL2: a 360x740 phone with touch and a
 * coarse pointer, English and French. Nothing here depends on the pointer type.
 */
test.use({
  viewport: { width: 360, height: 740 },
  hasTouch: true,
  isMobile: true,
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: ['--autoplay-policy=no-user-gesture-required'],
  },
});

async function shot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

async function start(page: Page, lang: 'en' | 'fr') {
  await page.goto('./');
  await page.getByTestId(`first-lang-${lang}`).tap();
  await page.getByTestId('first-next').tap();
  await page.getByTestId('first-done').tap();
  await expect(page.getByTestId('launch-all')).toBeVisible();
  await page.getByTestId('launch-all').tap();
}

const LANGS = [
  { lang: 'en', menu: 'Hands-free', title: 'Hands-free: Metronome' },
  { lang: 'fr', menu: 'Mains libres', title: 'Mains libres : Métronome' },
] as const;

for (const { lang, menu, title } of LANGS) {
  test(`touch: Menu → ${menu} opens the hands-free help in 2 taps (${lang})`, async ({
    page,
  }, testInfo) => {
    await start(page, lang);
    await page.getByRole('tab', { name: lang === 'fr' ? 'Métronome' : 'Metronome' }).tap();
    // The pointer is coarse here, as on a phone; the entry is offered anyway.
    const coarse = await page.evaluate(() => matchMedia('(any-pointer: coarse)').matches);
    expect(coarse).toBe(true);
    await page.getByTestId('open-menu').tap();
    await expect(page.getByTestId('open-handsfree')).toHaveText(menu);
    await page.getByTestId('open-handsfree').tap();
    await expect(page.getByTestId('handsfree-help')).toContainText(title);
    await shot(page, testInfo, `t42-1-help-${lang}`);
  });

  test(`Mains libres drawer: intro, switches with their explanation, pedal link, footer (${lang})`, async ({
    page,
  }, testInfo) => {
    await start(page, lang);
    await page.getByRole('tab', { name: lang === 'fr' ? 'Métronome' : 'Metronome' }).tap();
    await page.getByTestId('open-menu').tap();
    await page.getByTestId('open-settings').tap();
    await page.locator('[data-drawer="handsfree"]').tap();
    await expect(page.getByTestId('handsfree-intro')).toBeVisible();
    for (const id of ['keyboard', 'pedal', 'tapZone']) {
      const row = page.locator(`[data-setting="core.handsfree.${id}"]`);
      await expect(row).toBeVisible();
      await expect(row.getByTestId('setting-hint')).not.toBeEmpty();
    }
    await expect(page.getByTestId('handsfree-pedal-link')).toBeVisible();
    await expect(page.getByTestId('handsfree-footer-devices')).toBeVisible();
    await expect(page.getByTestId('handsfree-footer-tool')).toBeVisible();
    if (lang === 'fr') {
      await expect(page.getByTestId('handsfree-intro')).toHaveText(
        "Démarrer ou arrêter un outil sans lâcher l'instrument.",
      );
      await expect(page.getByTestId('handsfree-pedal-link')).toHaveText(
        'Associer les touches de la pédale ›',
      );
    }
    await shot(page, testInfo, `t42-2-drawer-${lang}`);
    await page.getByTestId('handsfree-footer-tool').scrollIntoViewIfNeeded();
    await shot(page, testInfo, `t42-2-drawer-footer-${lang}`);

    await page.getByTestId('handsfree-pedal-link').tap();
    await expect(page.getByTestId('settings-screen')).toBeHidden();
    await expect(page.getByTestId('handsfree-help')).toContainText(title);
  });
}

test('touch: the toggle key starts and stops the Metronome, and a learned pedal key does the same', async ({
  page,
}, testInfo) => {
  await start(page, 'en');
  await page.getByRole('tab', { name: 'Metronome' }).tap();
  const toggle = page.getByTestId('metronome-toggle');
  const idle = async () => page.evaluate(() => (document.activeElement as HTMLElement)?.blur());

  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await idle();
  await page.keyboard.press(' ');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await shot(page, testInfo, 't42-3-key-started');
  await page.keyboard.press(' ');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  // Learn a pedal key for the toggle action in the help, then use it.
  await page.getByTestId('open-menu').tap();
  await page.getByTestId('open-handsfree').tap();
  await page.getByTestId('pedal-learn-toggle').tap();
  await page.keyboard.press('b');
  await expect(page.getByTestId('pedal-key-toggle')).toHaveText('B');
  await shot(page, testInfo, 't42-3-pedal-learned');
  await page.getByTestId('handsfree-close').tap();
  await idle();
  await page.keyboard.press('b');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('b');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

for (const { lang } of LANGS) {
  test(`tool drawer: one Hands-free row, "${lang === 'fr' ? 'Comme partout' : 'Same as everywhere'}" until set for the tool (${lang})`, async ({
    page,
  }, testInfo) => {
    const same = lang === 'fr' ? 'Comme partout' : 'Same as everywhere';
    const own = lang === 'fr' ? 'Réglé pour cet outil' : 'Set for this tool';
    await start(page, lang);
    await page.getByRole('tab', { name: lang === 'fr' ? 'Métronome' : 'Metronome' }).tap();
    await page.getByTestId('open-menu').tap();
    await page.getByTestId('open-settings').tap();
    await page.locator('[data-drawer="metronome"]').tap();
    const status = page.getByTestId('handsfree-row-status');
    await expect(status).toHaveText(same);
    await expect(page.locator('[data-setting="core.handsfree.keyboard"]')).toHaveCount(0);
    await shot(page, testInfo, `t42-4-tool-row-${lang}`);
    await page.getByTestId('handsfree-row-open').tap();
    const keyboard = page.locator('[data-setting="core.handsfree.keyboard"] input');
    await expect(keyboard).toBeVisible();
    await keyboard.uncheck();
    await expect(status).toHaveText(own);
    await shot(page, testInfo, `t42-4-tool-row-set-${lang}`);
    // Not offered at "Whole app".
    await page.getByTestId('scope-app').check();
    await expect(page.getByTestId('handsfree-row-status')).toHaveCount(0);
  });
}
