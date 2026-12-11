import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { openDrawer, startApp } from './helpers';

/** Compact top bar with a single menu (T32), level RL2, at a 360x740 phone viewport. */
test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

/** Fixes the answer to `(any-pointer: fine)`; every other query stays the browser's. */
async function stubFinePointer(page: Page, fine: boolean) {
  await page.addInitScript((matches) => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query: string) =>
      query === '(any-pointer: fine)' ? ({ matches, media: query } as MediaQueryList) : real(query);
  }, fine);
}

async function shot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

/** First launch with `lang` as default and the other languages in `extras` enabled. */
async function startWith(page: Page, lang: string, extras: string[]) {
  await page.goto('./');
  await page.getByTestId(`first-lang-${lang}`).click();
  await page.getByTestId('first-next').click();
  for (const code of extras) await page.getByTestId(`extra-lang-${code}`).check();
  await page.getByTestId('first-done').click();
  await expect(page.getByTestId('launch-all')).toBeVisible();
}

async function size(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error('not visible');
  return box;
}

/** Tap 1: the menu button. Tap 2: the item. */
async function twoTaps(page: Page, item: string) {
  await page.getByTestId('open-menu').tap();
  await page.getByTestId(item).tap();
  await expect(page.getByTestId('app-menu')).toBeHidden();
}

const barHeight = async (page: Page) => (await size(page.locator('header.topbar'))).height;

test('the top bar is at most 56px high and names the tool on screen', async ({
  page,
}, testInfo) => {
  await startWith(page, 'en', ['es', 'fr']);
  const title = page.getByTestId('topbar-title');
  await expect(title).toHaveText('Music Training');
  expect(await barHeight(page)).toBeLessThanOrEqual(56);
  await page.getByTestId('launch-all').tap();
  for (const name of ['Tuner', 'Metronome', 'Drone', 'Recorder', 'Looper']) {
    await page.getByRole('tab', { name }).tap();
    await expect(title).toHaveText(name);
    expect(await barHeight(page), name).toBeLessThanOrEqual(56);
  }
  await page.getByRole('tab', { name: 'Metronome' }).tap();
  await shot(page, testInfo, 't32-1-top-bar');

  // Also with the largest text size (an app setting: changed from the start screen).
  await twoTaps(page, 'switch-launch');
  await twoTaps(page, 'open-settings');
  await openDrawer(page, 'display');
  await page.locator('#setting-core-textSize').selectOption({ label: 'Extra large' });
  await page.getByTestId('settings-close').tap();
  await page.getByTestId('launch-all').tap();
  await page.getByRole('tab', { name: 'Metronome' }).tap();
  expect(await barHeight(page)).toBeLessThanOrEqual(56);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
  await shot(page, testInfo, 't32-1-top-bar-largest-text');
});

test('every action of the old toolbar takes 2 taps, the language switch 1', async ({
  page,
}, testInfo) => {
  await stubFinePointer(page, true);
  await startWith(page, 'en', ['fr']);

  await twoTaps(page, 'switch-all');
  await expect(page.getByTestId('tool-panel')).toBeVisible();

  const dialogs = [
    ['open-presets', 'presets-screen', 'presets-close'],
    ['open-backup', 'backup-dialog', undefined],
    ['open-settings-file', 'sf-dialog', 'sf-close'],
    ['open-handsfree', 'handsfree-help', 'handsfree-close'],
    ['open-feedback', 'feedback-dialog', 'feedback-close'],
    ['open-settings', 'settings-screen', 'settings-close'],
  ] as const;
  for (const [item, dialog, close] of dialogs) {
    await twoTaps(page, item);
    await expect(page.getByTestId(dialog)).toBeVisible();
    await shot(page, testInfo, `t32-2-${item}`);
    if (close) await page.getByTestId(close).tap();
    else await page.keyboard.press('Escape');
    await expect(page.getByTestId(dialog)).toHaveCount(0);
  }

  // The view switcher also reaches a saved preset and the start screen.
  await twoTaps(page, 'open-presets');
  await page.getByTestId('preset-name').fill('Warm-up');
  await page.getByTestId('preset-save').tap();
  await expect(page.getByTestId('presets-list')).toContainText('Warm-up');
  await page.getByTestId('presets-close').tap();
  await twoTaps(page, 'switch-launch');
  await expect(page.getByTestId('launch-all')).toBeVisible();
  await page.getByTestId('open-menu').tap();
  const preset = page.getByTestId('app-menu').getByRole('button', { name: 'Warm-up' });
  await preset.tap();
  await expect(page.getByTestId('tool-panel')).toBeVisible();
  await page.getByTestId('open-menu').tap();
  await expect(preset).toHaveAttribute('aria-current', 'page');

  // One tap switches the language, even with the menu open.
  await page.getByTestId('lang-fr').tap();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.getByTestId('lang-en').tap();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await shot(page, testInfo, 't32-2-language');
});

test('menu button and items are at least 44x44px', async ({ page }, testInfo) => {
  await stubFinePointer(page, true);
  await startWith(page, 'en', ['es', 'fr']);
  await page.getByTestId('launch-all').tap();
  await page.getByTestId('open-menu').tap();
  const targets = [
    page.getByTestId('open-menu'),
    ...(await page.getByTestId('app-menu').getByRole('button').all()),
    ...(await page.locator('header.topbar [data-testid^="lang-"]').all()),
  ];
  // Menu button, 2 views, 6 actions, 3 languages.
  expect(targets).toHaveLength(12);
  for (const target of targets) {
    const box = await size(target);
    const name = (await target.getAttribute('data-testid')) ?? '';
    expect(box.width, name).toBeGreaterThanOrEqual(44);
    expect(box.height, name).toBeGreaterThanOrEqual(44);
  }
  await shot(page, testInfo, 't32-3-touch-targets');

  // A tap outside closes the menu without reaching what is below.
  await page.touchscreen.tap(10, 700);
  await expect(page.getByTestId('app-menu')).toBeHidden();
});

test('keyboard: Tab moves through the items, Enter activates, Escape returns to the button', async ({
  page,
}, testInfo) => {
  await stubFinePointer(page, true);
  await startApp(page);
  await page.getByTestId('launch-all').tap();
  await page.getByRole('tab', { name: 'Metronome' }).tap();
  const button = page.getByTestId('open-menu');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');

  for (const item of [
    'switch-launch',
    'switch-all',
    'open-presets',
    'open-backup',
    'open-settings-file',
    'open-handsfree',
    'open-feedback',
    'open-settings',
  ]) {
    await page.keyboard.press('Tab');
    await expect(page.getByTestId(item)).toBeFocused();
  }
  await shot(page, testInfo, 't32-4-keyboard-focus');

  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('app-menu')).toBeHidden();
  await expect(button).toBeFocused();

  await page.keyboard.press('Enter');
  await page.getByTestId('open-settings').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('settings-screen')).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
});

for (const fine of [true, false]) {
  test(`Hands-free is ${fine ? 'in' : 'not in'} the DOM with (any-pointer: fine) = ${fine}`, async ({
    page,
  }, testInfo) => {
    await stubFinePointer(page, fine);
    await startApp(page);
    await page.getByTestId('launch-all').tap();
    await page.getByTestId('open-menu').tap();
    await expect(page.getByTestId('open-settings')).toBeVisible();
    await expect(page.getByTestId('open-handsfree')).toHaveCount(fine ? 1 : 0);
    await shot(page, testInfo, `t32-5-handsfree-${fine ? 'present' : 'absent'}`);
  });
}

for (const lang of ['en', 'fr', 'es']) {
  test(`menu labels are not truncated in ${lang}`, async ({ page }, testInfo) => {
    await stubFinePointer(page, true);
    await startWith(page, lang, []);
    await page.getByTestId('launch-all').tap();
    await page.getByTestId('open-menu').tap();
    const items = await page.getByTestId('app-menu').getByRole('button').all();
    expect(items).toHaveLength(8);
    for (const item of items) {
      const fits = await item.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          el.scrollHeight <= el.clientHeight &&
          getComputedStyle(el).textOverflow !== 'ellipsis',
      );
      expect(fits, (await item.textContent()) ?? '').toBe(true);
    }
    const panel = await size(page.getByTestId('app-menu'));
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(360);
    await shot(page, testInfo, `t32-6-menu-${lang}`);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });
}
