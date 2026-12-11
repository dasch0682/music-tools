import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openDrawer, startApp } from './helpers';

// 1x1 PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==',
  'base64',
);

/** Records window.open calls instead of opening a tab (the test checks the URL, no network). */
async function interceptOpen(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __opened: unknown[] }).__opened = [];
    window.open = (...args: unknown[]) => {
      (window as unknown as { __opened: unknown[] }).__opened.push(args);
      return null;
    };
  });
}
const opened = (page: Page) =>
  page.evaluate(() => (window as unknown as { __opened: [string, string, string][] }).__opened);

/** Fails the test on any request that leaves the app's own origin. */
function watchNetwork(page: Page) {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:')) outside.push(r.url());
  });
  return outside;
}

test('feedback: open from a tool, live preview, GitHub link opened in a new tab with noopener, no network', async ({
  page,
}) => {
  await interceptOpen(page);
  const outside = watchNetwork(page);
  await startApp(page);
  await page.getByTestId('launch-all').click();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-feedback').click();
  const preview = page.getByTestId('feedback-preview');
  await expect(preview).toContainText('Screen: All tools');
  await expect(preview).toContainText('tab: tuner');

  // Required text; nothing offered before it.
  await expect(page.getByTestId('feedback-send-link')).toBeDisabled();
  await page.getByTestId('feedback-category').selectOption('idea');
  await page.getByTestId('feedback-text').fill('Please add a dark theme & more');
  await expect(preview).toContainText('[idea] Please add a dark theme & more');
  await expect(preview).toContainText('Settings snapshot');
  await page.getByTestId('feedback-snapshot').uncheck();
  await expect(preview).not.toContainText('Settings snapshot');
  // Nothing sent so far.
  expect(await opened(page)).toHaveLength(0);

  await page.getByTestId('feedback-send-link').click();
  const calls = await opened(page);
  expect(calls).toHaveLength(1);
  const [href, target, features] = calls[0] as [string, string, string];
  const url = new URL(href);
  expect(url.origin + url.pathname).toBe('https://github.com/dasch0682/mustrain/issues/new');
  expect(url.searchParams.get('labels')).toBe('feedback');
  expect(url.searchParams.get('title')).toBe('[idea] Please add a dark theme & more');
  expect(url.searchParams.get('body')).toContain('Please add a dark theme & more');
  expect(url.searchParams.get('body')).toContain('- Screen: All tools, tab: tuner');
  expect(target).toBe('_blank');
  expect(features).toContain('noopener');
  expect(href.length).toBeLessThanOrEqual(2000);
  expect(outside).toEqual([]);
});

test('feedback: file download works with the network off and its content equals the preview', async ({
  page,
  context,
}) => {
  await startApp(page);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-feedback').click();
  await expect(page.getByTestId('feedback-preview')).toContainText('launch screen');
  await page.getByTestId('feedback-text').fill('Offline note');
  await context.setOffline(true);
  const download = page.waitForEvent('download');
  await page.getByTestId('feedback-send-file').click();
  const dl = await download;
  expect(dl.suggestedFilename()).toMatch(
    /^mustrain-feedback-\d{4}-\d{2}-\d{2}\.mustrain-feedback\.json$/,
  );
  const file = JSON.parse(readFileSync((await dl.path()) as string, 'utf8')) as {
    app: string;
    format: number;
    text: string;
    snapshot?: { schemaVersion: number };
    context: { view: string; language: string };
  };
  expect(file).toMatchObject({
    app: 'mustrain-feedback',
    format: 1,
    text: 'Offline note',
    context: { view: 'launch', language: 'en' },
  });
  // Snapshot is ticked by default.
  expect(file.snapshot?.schemaVersion).toBeGreaterThan(0);
  await expect(page.getByTestId('feedback-done')).toContainText('File saved');
  await context.setOffline(false);
});

test('feedback: a screenshot chosen by the user shows a thumbnail, goes only into the file', async ({
  page,
}) => {
  await interceptOpen(page);
  await startApp(page);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-feedback').click();
  await page.getByTestId('feedback-text').fill('Look at this');
  await page.getByTestId('feedback-screenshot').setInputFiles({
    name: 'shot.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(page.getByTestId('feedback-thumb')).toBeVisible();
  await expect(page.getByTestId('feedback-preview')).toContainText('Screenshot: shot.png');
  await expect(page.getByTestId('feedback-send-link')).toBeDisabled();
  await expect(page.getByTestId('feedback-link-why')).toContainText('screenshot');

  // Wrong type is refused.
  await page.getByTestId('feedback-screenshot').setInputFiles({
    name: 'a.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF'),
  });
  await expect(page.getByTestId('feedback-screenshot-error')).toBeVisible();
  await expect(page.getByTestId('feedback-thumb')).toHaveCount(0);

  await page.getByTestId('feedback-screenshot').setInputFiles({
    name: 'shot.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  const download = page.waitForEvent('download');
  await page.getByTestId('feedback-send-file').click();
  const file = JSON.parse(readFileSync((await (await download).path()) as string, 'utf8')) as {
    screenshot: { name: string; type: string; size: number; data: string };
  };
  expect(file.screenshot).toMatchObject({ name: 'shot.png', type: 'image/png', size: PNG.length });
  expect(Buffer.from(file.screenshot.data, 'base64').equals(PNG)).toBe(true);
  expect(await opened(page)).toHaveLength(0);
});

test('feedback: also reachable from the settings menu of a tool, and writes nothing to storage', async ({
  page,
}) => {
  await startApp(page);
  await page.getByTestId('launch-all').click();
  const before = await page.evaluate(async () => {
    const dbs = await indexedDB.databases();
    return { local: localStorage.length, dbs: dbs.map((d) => d.name) };
  });
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await openDrawer(page, 'help');
  await page.getByTestId('settings-feedback').click();
  await expect(page.getByTestId('feedback-dialog')).toBeVisible();
  await page.getByTestId('feedback-text').fill('typed but never sent');
  await page.getByTestId('feedback-close').click();
  await expect(page.getByTestId('feedback-dialog')).toHaveCount(0);
  // Reopened: nothing was kept.
  await page.getByTestId('settings-feedback').click();
  await expect(page.getByTestId('feedback-text')).toHaveValue('');
  const after = await page.evaluate(async () => {
    const dbs = await indexedDB.databases();
    return { local: localStorage.length, dbs: dbs.map((d) => d.name) };
  });
  expect(after).toEqual(before);
});

for (const [lang, title, send] of [
  ['en', 'Send feedback', 'Download a feedback file'],
  ['es', 'Enviar comentarios', 'Descargar un archivo de comentarios'],
  ['fr', 'Envoyer un retour', 'Télécharger un fichier de retour'],
] as const) {
  test(`feedback form at phone width in ${lang} (screenshot)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./');
    await page.getByTestId(`first-lang-${lang}`).click();
    await page.getByTestId('first-next').click();
    await page.getByTestId('first-done').click();
    await page.getByTestId('launch-all').click();
    await page.getByTestId('open-menu').click();
    await page.getByTestId('open-feedback').click();
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByTestId('feedback-send-file')).toContainText(send);
    await page.getByTestId('feedback-text').fill(
      {
        en: 'The tuner needle jumps when I play the open A string.',
        es: 'La aguja del afinador salta al tocar la cuerda La al aire.',
        fr: "L'aiguille de l'accordeur saute sur la corde de la à vide.",
      }[lang],
    );
    await page.getByTestId('feedback-screenshot').setInputFiles({
      name: 'screen.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect(page.getByTestId('feedback-thumb')).toBeVisible();
    const overflow = await page.evaluate(() => {
      const d = document.querySelector('[data-testid="feedback-dialog"]') as HTMLElement;
      return d.scrollWidth > d.clientWidth;
    });
    expect(overflow).toBe(false);
    const path = `test-results/feedback/feedback-${lang}-phone.png`;
    await page.screenshot({ path });
    await testInfo.attach(`feedback-${lang}-phone`, { path, contentType: 'image/png' });
  });
}
