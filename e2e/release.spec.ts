import AxeBuilder from '@axe-core/playwright';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { passFirstLaunch, startApp } from './helpers';

/**
 * MVP QA (T25), level RL2 (SPEC §13 D17, D18): offline use, installability and a basic accessibility
 * pass in Chromium. Each check attaches screenshots to the test report as evidence.
 * Other browsers and phones are the manual matrix in `docs/checklists/T25-release-matrix.md`.
 */

/** Tool tabs in "All tools" order (`src/appTools.ts`), with their English tab names. */
const TOOLS = [
  ['tuner', 'Tuner'],
  ['metronome', 'Metronome'],
  ['drone', 'Drone'],
  ['recorder', 'Recorder'],
  ['looper', 'Looper'],
] as const;

/** Screenshot as evidence: saved under `test-results/` (uploaded by CI) and attached. */
async function shot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage: true });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

async function openTool(page: Page, name: string) {
  await page.getByRole('tab', { name }).click();
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('tool-panel')).toBeVisible();
}

test.describe('offline', () => {
  test('every tool and the settings menu work with the network off', async ({
    page,
    context,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await context.setOffline(true);
    // Any same-origin request that misses the cache fails while offline: collect them.
    const failed: string[] = [];
    page.on('requestfailed', (r) => failed.push(r.url()));
    await page.reload();
    await passFirstLaunch(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Music Training');
    await shot(page, testInfo, 'offline-launch');

    await page.getByTestId('launch-all').click();
    for (const [id, name] of TOOLS) {
      await openTool(page, name);
      await expect(page.getByTestId(id)).toBeVisible();
      await shot(page, testInfo, `offline-${id}`);
    }
    await page.getByTestId('open-menu').click();
    await page.getByTestId('open-settings').click();
    await expect(page.getByTestId('settings-screen')).toBeVisible();
    await shot(page, testInfo, 'offline-settings');

    expect(failed).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test.describe('install', () => {
  test('Chromium reports no installability errors', async ({ playwright, baseURL }, testInfo) => {
    // Playwright's default contexts are incognito, which Chromium never offers to install:
    // use a persistent profile in a fresh folder instead (outside test-results, not uploaded).
    const profile = mkdtempSync(join(tmpdir(), 'mustrain-install-'));
    const context = await playwright.chromium.launchPersistentContext(profile, {
      ...(baseURL ? { baseURL } : {}),
      ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    });
    try {
      const page = await context.newPage();
      await page.goto('./');
      await page.evaluate(() => navigator.serviceWorker.ready);
      const cdp = await context.newCDPSession(page);
      // Chromium's own install check (manifest, icons, service worker, start_url in scope).
      const result = (await cdp.send('Page.getInstallabilityErrors')) as {
        installabilityErrors: { errorId: string }[];
      };
      expect(result.installabilityErrors.map((e) => e.errorId)).toEqual([]);
      await shot(page, testInfo, 'install-first-load');
    } finally {
      await context.close();
      rmSync(profile, { recursive: true, force: true });
    }
  });

  test('manifest icons are served as PNG at their declared sizes', async ({ page, request }) => {
    await page.goto('./');
    const res = await request.get('/mustrain/manifest.webmanifest');
    const manifest = (await res.json()) as {
      display: string;
      start_url: string;
      icons: { src: string; sizes: string; type: string }[];
    };
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/mustrain/');
    for (const icon of manifest.icons) {
      const img = await request.get(icon.src);
      expect(img.ok(), icon.src).toBe(true);
      expect(img.headers()['content-type']).toBe(icon.type);
      const body = await img.body();
      // PNG IHDR: width and height are big-endian 32-bit integers at bytes 16 and 20.
      const size = `${body.readUInt32BE(16)}x${body.readUInt32BE(20)}`;
      expect(size, icon.src).toBe(icon.sizes);
    }
  });
});

test.describe('accessibility', () => {
  /** axe-core rules for WCAG 2.1 levels A and AA. */
  const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

  async function scan(page: Page, testInfo: TestInfo, name: string) {
    await shot(page, testInfo, `a11y-${name}`);
    const { violations, incomplete } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    // "Incomplete" results need a human, except a prohibited ARIA attribute, which is a fault.
    const prohibited = incomplete.filter((r) => r.id === 'aria-prohibited-attr');
    const summary = [...violations, ...prohibited].map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
    );
    expect(summary, name).toEqual([]);
  }

  for (const scheme of ['light', 'dark'] as const) {
    test(`no WCAG A/AA violations found by axe (${scheme})`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('./');
      await expect(page.getByTestId('first-launch')).toBeVisible();
      await scan(page, testInfo, `${scheme}-first-launch`);
      await passFirstLaunch(page);
      await scan(page, testInfo, `${scheme}-launch`);
      await page.getByTestId('launch-all').click();
      for (const [id, name] of TOOLS) {
        await openTool(page, name);
        await scan(page, testInfo, `${scheme}-${id}`);
      }
      await page.getByTestId('open-menu').click();
      await page.getByTestId('open-settings').click();
      await expect(page.getByTestId('settings-screen')).toBeVisible();
      await scan(page, testInfo, `${scheme}-settings`);
      await page.locator('[data-drawer="metronome"]').click();
      await scan(page, testInfo, `${scheme}-settings-drawer`);
    });
  }

  test('tabs and the settings menu can be used with the keyboard only', async ({ page }) => {
    await startApp(page);
    await page.getByTestId('launch-all').focus();
    await page.keyboard.press('Enter');
    const tab = page.getByRole('tab', { name: 'Metronome' });
    await tab.focus();
    await page.keyboard.press('Enter');
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('open-menu').focus();
    await page.keyboard.press('Enter');
    await page.getByTestId('open-settings').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('settings-screen')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings-screen')).toHaveCount(0);
  });

  test('the page language follows the chosen language', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('first-lang-fr').click();
    await page.getByTestId('first-next').click();
    await page.getByTestId('first-done').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  });
});
