import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { closeAdvanced, openAdvanced } from './helpers';

/**
 * Essential controls visible without scrolling in the Metronome and the Tuner (T33), level RL2,
 * at a 360x740 phone viewport, menu closed, page freshly loaded.
 */
test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

const TOOLS = {
  Metronome: {
    names: { en: 'Metronome', fr: 'Métronome' },
    essentials: [
      'metronome-tempo',
      'metronome-beats',
      'metronome-unit',
      'metronome-toggle',
      'advanced-open',
    ],
    panel: [
      'metronome-accents',
      'metronome-subdivision',
      'metronome-swing',
      'metronome-count-in',
      'metronome-sound',
      'metronome-vibrate',
      'metronome-silent',
      'mini-drone-toggle',
      'mini-drone-note',
    ],
  },
  Tuner: {
    names: { en: 'Tuner', fr: 'Accordeur' },
    essentials: ['tuner-tuning', 'tuner-needle', 'tuner-toggle', 'advanced-open'],
    panel: ['tuner-sensitivity', 'tuner-a4'],
  },
} as const;
type Tool = keyof typeof TOOLS;
type Lang = 'en' | 'fr';

async function shot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

/** Value of a stored setting, read from IndexedDB (writes are asynchronous). */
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

/** First launch in `lang`, then a fresh load of the page. */
async function setUp(page: Page, lang: Lang) {
  await page.goto('./');
  await page.getByTestId(`first-lang-${lang}`).tap();
  await page.getByTestId('first-next').tap();
  await page.getByTestId('first-done').tap();
  await expect(page.getByTestId('launch-all')).toBeVisible();
  await expect.poll(() => stored(page, 'core.language.setupDone')).toBe(true);
  await page.reload();
}

async function openTool(page: Page, tool: Tool, lang: Lang) {
  await page.getByTestId('launch-all').tap();
  await page.getByRole('tab', { name: TOOLS[tool].names[lang] }).tap();
  await expect(page.getByTestId('tool-panel')).toBeVisible();
}

/** Every essential is wholly on screen, and nothing has been or needs to be scrolled. */
async function expectFits(page: Page, tool: Tool, context: string) {
  await expect(page.getByTestId('app-menu')).toBeHidden();
  for (const id of TOOLS[tool].essentials) {
    await expect(page.getByTestId(id), `${context} ${id}`).toBeInViewport({ ratio: 1 });
  }
  const scroll = await page.evaluate(() => {
    const main = document.querySelector('main') as HTMLElement;
    const root = document.documentElement;
    return {
      top: main.scrollTop + window.scrollY,
      view: main.scrollHeight - main.clientHeight,
      page: root.scrollHeight - root.clientHeight,
    };
  });
  expect(scroll, context).toEqual({ top: 0, view: 0, page: 0 });
}

for (const lang of ['en', 'fr'] as const) {
  for (const tool of ['Metronome', 'Tuner'] as const) {
    test(`${tool} essentials fit without scrolling (${lang})`, async ({ page }, testInfo) => {
      await setUp(page, lang);
      await openTool(page, tool, lang);
      await expectFits(page, tool, lang);
      await shot(page, testInfo, `t33-${tool.toLowerCase()}-${lang}`);
    });
  }

  test(`Tuner still fits with each saved instrument (${lang})`, async ({ page }, testInfo) => {
    await setUp(page, lang);
    await openTool(page, 'Tuner', lang);
    const select = page.getByTestId('tuner-tuning');
    const values = await select
      .locator('option')
      .evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
    expect(values.length).toBeGreaterThan(1);
    for (const value of values) {
      await select.selectOption(value);
      await expectFits(page, 'Tuner', `${lang} ${value}`);
    }
    // The instrument is remembered: a fresh load with the most strings still fits.
    await select.selectOption('guitar.standard');
    await expect.poll(() => stored(page, 'tuner.tuning')).toBe('guitar.standard');
    await page.reload();
    await openTool(page, 'Tuner', lang);
    await expect(select).toHaveValue('guitar.standard');
    await expectFits(page, 'Tuner', `${lang} reloaded`);
    await shot(page, testInfo, `t33-tuner-guitar-${lang}`);
  });
}

test('other controls are gone from the main views and reachable in the panel', async ({
  page,
}, testInfo) => {
  await setUp(page, 'en');
  await page.getByTestId('launch-all').tap();
  const all = [...TOOLS.Metronome.panel, ...TOOLS.Tuner.panel];
  for (const tool of ['Metronome', 'Tuner'] as const) {
    await page.getByRole('tab', { name: tool }).tap();
    const view = page.getByTestId('tool-panel');
    for (const id of all) await expect(view.getByTestId(id)).toHaveCount(0);
    await shot(page, testInfo, `t33-${tool.toLowerCase()}-main-view`);
    await openAdvanced(page);
    for (const id of TOOLS[tool].panel) {
      const control = page.getByTestId(id);
      await control.scrollIntoViewIfNeeded();
      await expect(control).toBeInViewport();
    }
    await shot(page, testInfo, `t33-${tool.toLowerCase()}-panel`);
    await closeAdvanced(page);
  }
});
