import { expect, test } from '@playwright/test';
import { startApp } from './helpers';

test('first launch: pick default language, optional extras, then quick switch', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pick your default language');
  await page.getByTestId('first-lang-es').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Elige tu idioma predeterminado',
  );
  await page.getByTestId('first-next').click();
  await page.getByTestId('extra-lang-fr').check();
  await page.getByTestId('first-done').click();
  await expect(page.getByTestId('launch-all')).toContainText('Todas las herramientas');
  await expect(page.getByTestId('lang-en')).toHaveCount(0);
  await page.getByTestId('lang-fr').click();
  await expect(page.getByTestId('launch-all')).toContainText('Tous les outils');
});

for (const [name, size] of [
  ['phone portrait', { width: 390, height: 844 }],
  ['tablet portrait', { width: 768, height: 1024 }],
  ['tablet landscape', { width: 1024, height: 768 }],
  ['desktop', { width: 1440, height: 900 }],
] as const) {
  test(`no horizontal page scroll on ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await startApp(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
}

test('tab bar scrolls sideways when tabs overflow', async ({ page }) => {
  await startApp(page);
  await page.getByTestId('launch-all').click();
  // No tools are registered yet: inject overflowing tabs to check the bar's CSS.
  const scrolls = await page.getByTestId('tabbar').evaluate((bar) => {
    for (let i = 0; i < 20; i++) {
      const b = document.createElement('button');
      b.className = bar.firstElementChild?.className ?? '';
      b.textContent = `Tab number ${i}`;
      b.style.cssText = 'flex:0 0 auto;min-width:6rem';
      bar.append(b);
    }
    const overflowX = getComputedStyle(bar).overflowX;
    bar.scrollLeft = 200;
    return { overflowX, wide: bar.scrollWidth > bar.clientWidth, moved: bar.scrollLeft > 0 };
  });
  expect(scrolls).toEqual({ overflowX: 'auto', wide: true, moved: true });
});

test('settings persist across reloads; the settings menu opens from the top bar', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByTestId('first-lang-fr').click();
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await expect(page.getByTestId('launch-all')).toContainText('Tous les outils');
  // Writes are persisted asynchronously: wait until the setup flag is stored before reloading.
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
                resolve(
                  (all.result as { entry?: { id?: string } }[]).some(
                    (i) => i.entry?.id === 'core.language.setupDone',
                  ),
                );
              };
            };
          }),
      ),
    )
    .toBe(true);
  await page.reload();
  await expect(page.getByTestId('first-launch')).toHaveCount(0);
  await expect(page.getByTestId('launch-all')).toContainText('Tous les outils');
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('settings-screen')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-screen')).toHaveCount(0);
});
