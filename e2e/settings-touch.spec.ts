import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { openDrawer } from './helpers';

/** Sliders and 44 px touch targets in the settings drawers (T41), level RL2, at a 360x740 phone. */
test.use({ viewport: { width: 360, height: 740 } });

const MIN_TARGET = 44;
const DRAWERS = ['tuner', 'metronome', 'drone', 'music', 'display', 'storage'] as const;

async function shot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage: true });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

async function start(page: Page, lang: 'en' | 'fr') {
  await page.goto('./');
  await page.getByTestId(`first-lang-${lang}`).click();
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await expect(page.getByTestId('launch-all')).toBeVisible();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('settings-screen')).toBeVisible();
}

/** Stored value of a setting in IndexedDB (same reader as advanced.spec.ts). */
const stored = (page: Page, id: string) =>
  page.evaluate(
    (id) =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('mustrain');
        open.onerror = () => resolve(undefined);
        open.onsuccess = () => {
          const db = open.result;
          const all = db.transaction('settings').objectStore('settings').getAll();
          all.onerror = () => resolve(undefined);
          all.onsuccess = () => {
            db.close();
            const items = all.result as { entry?: { id?: string; value?: unknown } }[];
            resolve(items.find((i) => i.entry?.id === id)?.entry?.value);
          };
        };
      }),
    id,
  );

const row = (page: Page, id: string) => page.locator(`[data-setting="${id}"]`);
const slider = (page: Page, id: string) => row(page, id).locator('input[type="range"]');
const numberField = (page: Page, id: string) => row(page, id).locator('input[type="number"]');

test('tuner sensitivity and drone volume: slider and number field stay in sync and store the value', async ({
  page,
}, testInfo) => {
  await start(page, 'en');
  for (const [drawer, id] of [
    ['tuner', 'tuner.sensitivity'],
    ['drone', 'drone.volume'],
  ] as const) {
    await openDrawer(page, drawer);
    const range = slider(page, id);
    const number = numberField(page, id);
    await expect(range).toBeVisible();
    await expect(number).toBeVisible();

    // Slider to the number field and the stored value.
    await range.focus();
    await page.keyboard.press('Home');
    await expect(number).toHaveValue('0');
    await expect.poll(() => stored(page, id)).toBe(0);
    await page.keyboard.press('End');
    await expect(number).toHaveValue('100');
    await expect.poll(() => stored(page, id)).toBe(100);

    // Number field to the slider and the stored value.
    await number.fill('70');
    await number.press('Tab');
    await expect(range).toHaveValue('70');
    await expect.poll(() => stored(page, id)).toBe(70);

    // Outside 0–100 is refused and the last valid value comes back.
    await number.fill('150');
    await number.press('Tab');
    await expect(number).toHaveValue('70');
    await expect(range).toHaveValue('70');
    await expect.poll(() => stored(page, id)).toBe(70);
    await expect(row(page, id).getByRole('alert')).toBeVisible();

    await shot(page, testInfo, `t41-${drawer}-slider-en`);
    await page.getByTestId('settings-back').click();
  }
});

test('the slider works with the arrow keys by its step and is named like its setting', async ({
  page,
}, testInfo) => {
  await start(page, 'en');
  await openDrawer(page, 'tuner');
  const range = slider(page, 'tuner.sensitivity');
  const number = numberField(page, 'tuner.sensitivity');
  const label = (await page.locator('label[for="setting-tuner-sensitivity"]').innerText()).trim();
  await expect(range).toHaveAccessibleName(label);

  await range.focus();
  const before = Number(await number.inputValue());
  await page.keyboard.press('ArrowRight');
  await expect(number).toHaveValue(String(before + 1));
  await expect.poll(() => stored(page, 'tuner.sensitivity')).toBe(before + 1);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(number).toHaveValue(String(before - 1));
  await expect.poll(() => stored(page, 'tuner.sensitivity')).toBe(before - 1);
  await shot(page, testInfo, 't41-keyboard-en');
});

/** Every visible checkbox, radio, select, number field, slider and button of the open drawer. */
async function smallTargets(page: Page, drawer: string): Promise<string[]> {
  const controls = page.getByTestId('settings-screen').locator('input, select, button');
  const small: string[] = [];
  const count = await controls.count();
  for (let i = 0; i < count; i++) {
    const el: Locator = controls.nth(i);
    if (!(await el.isVisible())) continue;
    const box = await el.boundingBox();
    if (!box || box.width < MIN_TARGET || box.height < MIN_TARGET) {
      const name = (await el.getAttribute('data-testid')) ?? (await el.getAttribute('id')) ?? '';
      small.push(`${drawer}: ${name} ${box?.width ?? 0}x${box?.height ?? 0}`);
    }
  }
  return small;
}

for (const lang of ['en', 'fr'] as const) {
  test(`every control of the six drawers is at least 44x44 px at 360x740 in ${lang}`, async ({
    page,
  }, testInfo) => {
    await start(page, lang);
    const failures: string[] = [];
    for (const drawer of DRAWERS) {
      await openDrawer(page, drawer);
      failures.push(...(await smallTargets(page, drawer)));
      await shot(page, testInfo, `t41-${drawer}-${lang}`);
      await page.getByTestId('settings-back').click();
      await expect(page.getByTestId('settings-screen')).toBeVisible();
    }
    expect(failures).toEqual([]);
  });
}
