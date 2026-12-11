import { writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { closeAdvanced, openAdvanced, openStorageDrawer, startApp } from './helpers';

/** Per-tool Advanced settings panel (T34), level RL2, at a 360x740 phone viewport. */
test.use({
  viewport: { width: 360, height: 740 },
  hasTouch: true,
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: ['--autoplay-policy=no-user-gesture-required'],
  },
});

const METRONOME = [
  'metronome-accents',
  'metronome-subdivision',
  'metronome-swing',
  'metronome-count-in',
  'metronome-sound',
  'metronome-vibrate',
  'metronome-silent',
  'mini-drone-toggle',
  'mini-drone-note',
];
const TUNER = ['tuner-sensitivity', 'tuner-a4'];

async function shot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

async function openTool(page: Page, name: 'Tuner' | 'Metronome') {
  await page.getByRole('tab', { name }).click();
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
}

async function start(page: Page, tool: 'Tuner' | 'Metronome') {
  await startApp(page);
  await page.getByTestId('launch-all').tap();
  await openTool(page, tool);
}

const panel = (page: Page) => page.getByTestId('advanced-panel');
const button = (page: Page) => page.getByTestId('advanced-open');

async function box(page: Page) {
  const b = await panel(page).boundingBox();
  if (!b) throw new Error('panel not visible');
  return b;
}

test('each tool has its own panel; no advanced control is in the main view', async ({
  page,
}, testInfo) => {
  await start(page, 'Tuner');
  for (const [tool, own, other] of [
    ['Tuner', TUNER, METRONOME],
    ['Metronome', METRONOME, TUNER],
  ] as const) {
    await openTool(page, tool);
    const view = page.getByTestId('tool-panel');
    for (const id of [...own, ...other]) await expect(view.getByTestId(id)).toHaveCount(0);
    await expect(view.getByTestId('more')).toHaveCount(0);
    for (const id of own) await expect(page.getByTestId(id)).toBeHidden();
    await shot(page, testInfo, `${tool}-main-view`);

    await button(page).tap(); // one tap
    await expect(page.getByRole('dialog', { name: `Advanced settings: ${tool}` })).toBeVisible();
    for (const id of own) await expect(panel(page).getByTestId(id)).toBeVisible();
    for (const id of other) await expect(page.getByTestId(id)).toHaveCount(0);
    await shot(page, testInfo, `${tool}-panel-360`);
    const results = await new AxeBuilder({ page })
      .include('[data-testid="advanced-panel"]')
      .analyze();
    expect(results.violations).toEqual([]);
    await closeAdvanced(page);
  }
});

/** A v9 settings file that hid all 7 panel controls (removed switches, SPEC §13 D27). */
function oldFile() {
  const hidden = [
    'tuner.feature.sensitivity',
    'tuner.feature.reference',
    ...['accents', 'subdivisions', 'silent', 'countIn', 'sound'].map(
      (f) => `metronome.feature.${f}`,
    ),
  ];
  return {
    app: 'mustrain-settings',
    format: 1,
    schemaVersion: 9,
    appVersion: '0.0.1',
    createdAt: '2026-01-01T00:00:00.000Z',
    presets: [],
    entries: [
      { id: 'core.language', level: 'app', scope: {}, value: 'en' },
      { id: 'core.language.setupDone', level: 'app', scope: {}, value: true },
      ...hidden.flatMap((id) => [
        { id, level: 'app', scope: {}, value: false },
        { id, level: 'tool', scope: { tool: id.split('.')[0] }, value: false },
      ]),
    ],
  };
}

test('a v9 file that hid the panel controls: they and the button are all shown', async ({
  page,
}, testInfo) => {
  const path = testInfo.outputPath('v9.mustrain-settings.json');
  writeFileSync(path, JSON.stringify(oldFile()));
  await startApp(page);
  await openStorageDrawer(page);
  await page.getByTestId('open-settings-file').click();
  await page.getByTestId('sf-file').setInputFiles(path);
  await expect(page.getByTestId('sf-notices')).toContainText('Upgraded from v9 to v11');
  await page.getByTestId('sf-apply').click();
  await expect(page.getByTestId('sf-done')).toBeVisible();
  await page.reload();
  // The Storage drawer is in the address: it is open again after a reload.
  await page.getByTestId('settings-close').click();
  await page.getByTestId('launch-all').tap();

  await openTool(page, 'Tuner');
  for (const [mode, shown] of [
    ['listen', TUNER],
    ['play', ['tuner-a4']],
  ] as const) {
    await page.getByTestId(`tuner-mode-${mode}`).tap();
    await expect(button(page)).toBeVisible();
    await openAdvanced(page);
    for (const id of shown) await expect(panel(page).getByTestId(id)).toBeVisible();
    if (mode === 'play') await expect(page.getByTestId('tuner-sensitivity')).toHaveCount(0);
    await shot(page, testInfo, `t38-tuner-${mode}-panel`);
    await closeAdvanced(page);
  }

  await openTool(page, 'Metronome');
  await expect(button(page)).toBeVisible();
  await openAdvanced(page);
  for (const id of METRONOME) await expect(page.getByTestId(id)).toBeAttached();
  await shot(page, testInfo, 't38-metronome-panel-top');
  for (const id of METRONOME) {
    await page.getByTestId(id).scrollIntoViewIfNeeded();
    await expect(page.getByTestId(id)).toBeInViewport();
  }
  await shot(page, testInfo, 't38-metronome-panel-bottom');
});

test('the panel closes with its close button, the backdrop and Escape', async ({
  page,
}, testInfo) => {
  await start(page, 'Metronome');
  await button(page).tap();
  await page.getByTestId('advanced-close').tap();
  await expect(panel(page)).toBeHidden();
  await button(page).tap();
  await shot(page, testInfo, 'panel-open-with-backdrop');
  await page.touchscreen.tap(180, 40); // above the sheet
  await expect(panel(page)).toBeHidden();
  await button(page).tap();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(button(page)).toBeFocused();
  await shot(page, testInfo, 'panel-closed');
});

test('keyboard focus goes into the panel, stays there and comes back', async ({
  page,
}, testInfo) => {
  await start(page, 'Metronome');
  await button(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('advanced-close')).toBeFocused();
  await expect(button(page)).toHaveAttribute('aria-expanded', 'true');
  const inside = () => panel(page).evaluate((el) => el.contains(document.activeElement));
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press(key);
      expect(await inside(), `${key} ${i}`).toBe(true);
    }
  }
  await shot(page, testInfo, 'panel-keyboard-focus');
  await page.keyboard.press('Escape');
  await expect(button(page)).toBeFocused();
  await expect(button(page)).toHaveAttribute('aria-expanded', 'false');
});

test('the panel scrolls inside itself, never the main view', async ({ page }, testInfo) => {
  // A short screen, so the panel content cannot fit whatever the fonts of the machine.
  await page.setViewportSize({ width: 360, height: 500 });
  await start(page, 'Metronome');
  await button(page).scrollIntoViewIfNeeded();
  const main = () =>
    page.locator('main.content').evaluate((el) => [el.scrollTop, el.scrollHeight] as const);
  const before = await main();
  await button(page).tap();
  const body = page.getByTestId('advanced-body');
  expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  expect(await main()).toEqual(before);

  const b = await box(page);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height - 40);
  // Past the end of the panel's content, then over the backdrop.
  await page.mouse.wheel(0, 3000);
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.mouse.wheel(0, 3000);
  await page.mouse.move(180, 20);
  await page.mouse.wheel(0, -3000);
  await page.mouse.wheel(0, 3000);
  await page.waitForTimeout(300);
  expect(await main()).toEqual(before);
  await shot(page, testInfo, 'panel-scrolled');
});

test('bottom sheet at 360px, side panel at 1024px', async ({ page }, testInfo) => {
  await start(page, 'Metronome');
  await button(page).tap();
  let b = await box(page);
  expect([b.x, b.width, Math.round(b.y + b.height)]).toEqual([0, 360, 740]);
  expect(b.y).toBeGreaterThan(0);
  await shot(page, testInfo, 'bottom-sheet-360');

  await page.setViewportSize({ width: 1024, height: 768 });
  b = await box(page);
  expect([b.y, b.height, Math.round(b.x + b.width)]).toEqual([0, 768, 1024]);
  expect(b.x).toBeGreaterThan(0);
  await shot(page, testInfo, 'side-panel-1024');
});

test('changes apply at once while the metronome keeps running', async ({ page }, testInfo) => {
  // Record oscillators started by the page (real Web Audio; nothing is heard in CI).
  await page.addInitScript(() => {
    const started: string[] = [];
    (window as unknown as { started: string[] }).started = started;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      started.push(this.type);
      return start.call(this, when);
    };
  });
  const started = () => page.evaluate(() => (window as unknown as { started: string[] }).started);
  const status = page.getByTestId('metronome-status');
  await start(page, 'Metronome');
  await page.getByTestId('metronome-toggle').tap();
  await expect(status).toHaveText('Playing');
  await expect.poll(async () => (await started()).length).toBeGreaterThan(0);
  expect(await started()).not.toContain('triangle');

  await button(page).tap();
  await page.getByTestId('metronome-sound').selectOption('wood');
  await expect.poll(started).toContain('triangle');
  await page.getByTestId('metronome-subdivision').selectOption('eighths');
  await expect(page.getByTestId('metronome-pulse')).toHaveAttribute('data-sub', '1');
  await expect(status).toHaveText('Playing');
  await shot(page, testInfo, 'panel-while-playing');

  // The drone joins the running click.
  const before = (await started()).length;
  await page.getByTestId('mini-drone-toggle').tap();
  await expect(page.getByTestId('mini-drone-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await started()).length).toBeGreaterThan(before);

  await page.getByTestId('mini-drone-toggle').tap();
  await page.getByTestId('metronome-silent').check();
  await page.waitForTimeout(800); // clicks already scheduled, and the drone's fade-out
  const silent = (await started()).length;
  await page.waitForTimeout(1200);
  expect((await started()).length).toBe(silent);
  await expect(status).toHaveText('Playing');
  await closeAdvanced(page);
  await expect(status).toHaveText('Playing');
});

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

test('settings changed in the panel survive a reload', async ({ page }, testInfo) => {
  await start(page, 'Metronome');
  await openAdvanced(page);
  await page.getByTestId('metronome-subdivision').selectOption('eighths');
  await page.getByTestId('metronome-swing').fill('67');
  await page.getByTestId('metronome-sound').selectOption('wood');
  await page.getByTestId('metronome-count-in').selectOption('2');
  await page.getByTestId('metronome-silent').check();
  await page.getByTestId('metronome-vibrate').check();
  await page.getByTestId('metronome-beat').nth(1).tap();
  const accent = await page.getByTestId('metronome-beat').nth(1).getAttribute('data-accent');
  await page.getByTestId('mini-drone-note').selectOption({ label: 'D' });
  await closeAdvanced(page);
  await openTool(page, 'Tuner');
  await openAdvanced(page);
  await page.getByTestId('tuner-sensitivity').fill('70');
  await page.getByTestId('tuner-a4').selectOption('442');

  // The same keys as before the panel existed.
  await expect.poll(() => stored(page, 'core.music.a4')).toBe(442);
  await expect.poll(() => stored(page, 'tuner.sensitivity')).toBe(70);
  await expect.poll(() => stored(page, 'drone.note')).toBe(2);

  await page.reload();
  await page.getByTestId('launch-all').tap();
  await openTool(page, 'Tuner');
  await openAdvanced(page);
  await expect(page.getByTestId('tuner-sensitivity')).toHaveValue('70');
  await expect(page.getByTestId('tuner-a4')).toHaveValue('442');
  await shot(page, testInfo, 'tuner-after-reload');
  await closeAdvanced(page);
  await openTool(page, 'Metronome');
  await openAdvanced(page);
  await expect(page.getByTestId('metronome-subdivision')).toHaveValue('eighths');
  await expect(page.getByTestId('metronome-swing')).toHaveValue('67');
  await expect(page.getByTestId('metronome-sound')).toHaveValue('wood');
  await expect(page.getByTestId('metronome-count-in')).toHaveValue('2');
  await expect(page.getByTestId('metronome-silent')).toBeChecked();
  await expect(page.getByTestId('metronome-vibrate')).toBeChecked();
  await expect(page.getByTestId('metronome-beat').nth(1)).toHaveAttribute(
    'data-accent',
    String(accent),
  );
  await expect(page.getByTestId('mini-drone-note')).toHaveValue('2');
  await shot(page, testInfo, 'metronome-after-reload');
});
