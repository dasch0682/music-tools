import { expect, test, type Page } from '@playwright/test';
import { openDrawer, startApp } from './helpers';

/**
 * Cleanup helper (T29; SPEC §7, §13 D9–D12) in a real browser: real IndexedDB, real hash worker.
 * The data is seeded through the e2e harness page into the app's own database (same origin), with
 * past clock values, then the app is opened and the helper used like a person would.
 */

const DAY = 24 * 60 * 60 * 1000;

/** Seeds four valid WAV files (so a browser can load them) with past clock values. */
async function seed(page: Page) {
  await page.goto('e2e/harness/data.html');
  await page.waitForFunction(() => document.body.dataset.ready === 'yes');
  return page.evaluate(async (day) => {
    const h = window.harness;
    // 48 kHz, 16 bit, stereo: about 0.19 MB per second.
    const wav = (seconds: number, fill: number) => {
      const n = seconds * 192_000;
      const buf = new ArrayBuffer(44 + n);
      const v = new DataView(buf);
      const str = (o: number, text: string) =>
        [...text].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      str(0, 'RIFF');
      v.setUint32(4, 36 + n, true);
      str(8, 'WAVEfmt ');
      v.setUint32(16, 16, true);
      v.setUint16(20, 1, true);
      v.setUint16(22, 2, true);
      v.setUint32(24, 48_000, true);
      v.setUint32(28, 192_000, true);
      v.setUint16(32, 4, true);
      v.setUint16(34, 16, true);
      str(36, 'data');
      v.setUint32(40, n, true);
      new Uint8Array(buf, 44).fill(fill);
      return new Blob([buf], { type: 'audio/wav' });
    };
    const clock = { now: Date.now() - 200 * day };
    const st = await h.openStorage({ indexedDB, name: 'mustrain', now: () => clock.now });
    const add = async (blob: Blob) => st.finalId(await st.putData(blob));
    // A: freed 45 days ago (stored 200 days ago). B: in use. C: freed 3 days ago.
    // D: bigger, never used, stored 2 days ago.
    const a = await add(wav(5, 128));
    const b = await add(wav(10, 129));
    const c = await add(wav(2, 130));
    await st.put('takes', { id: 'take-a', dataRefs: { audio: a } });
    await st.put('takes', { id: 'take-b', dataRefs: { audio: b } });
    await st.put('takes', { id: 'take-c', dataRefs: { audio: c } });
    clock.now = Date.now() - 45 * day;
    await st.delete('takes', 'take-a');
    clock.now = Date.now() - 3 * day;
    await st.delete('takes', 'take-c');
    clock.now = Date.now() - 2 * day;
    const d = await add(wav(15, 131));
    await st.whenSettled();
    return { a, b, c, d };
  }, DAY);
}

async function openHelper(page: Page) {
  await startApp(page);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await openDrawer(page, 'storage');
  await page.getByTestId('open-cleanup').click();
  await expect(page.getByTestId('cleanup-helper')).toBeVisible();
}

const helper = (page: Page) => page.getByTestId('cleanup-helper');
const row = (page: Page, id: string) =>
  page.locator(`[data-testid="cleanup-row"][data-id="${id}"]`);

test('settings open the helper; the bar covers data only; unused-for-a-month counts from the last pointer removal', async ({
  page,
}) => {
  const ids = await seed(page);
  await openHelper(page);

  // Storage bar: data only, with limit and real room left.
  await expect(helper(page).getByTestId('legend-used')).toContainText('Used: 1.8 MB');
  await expect(helper(page).getByTestId('legend-unused')).toContainText('Unused:');
  await expect(helper(page).getByTestId('legend-free')).toContainText('Free before the limit:');
  await expect(helper(page).getByTestId('bar-limit')).toContainText('Space limit:');
  await expect(helper(page).getByTestId('bar-room')).toContainText('Real room left:');

  // Only A qualifies: C was freed 3 days ago, D never had a pointer and is 2 days old, B is used.
  await expect(page.getByTestId('cleanup-row')).toHaveCount(1);
  await expect(row(page, ids.a)).toBeVisible();
  await expect(row(page, ids.a).getByTestId('cleanup-age')).toHaveText('Unused for 45 d');
  await expect(row(page, ids.a).getByTestId('cleanup-size')).toContainText('MB');
});

test('largest 10 files: sorted by size, used ones shown but not deletable', async ({ page }) => {
  const ids = await seed(page);
  await openHelper(page);
  await page.getByTestId('cleanup-tab-largest').click();
  const order = await page
    .getByTestId('cleanup-row')
    .evaluateAll((rows) => rows.map((r) => (r as HTMLElement).dataset.id));
  expect(order).toEqual([ids.d, ids.b, ids.a, ids.c]);
  await expect(row(page, ids.b)).toHaveAttribute('data-used', 'true');
  await expect(row(page, ids.b).getByTestId('cleanup-check')).toHaveCount(0);
  await expect(row(page, ids.b).getByTestId('cleanup-used')).toContainText('cannot be deleted');
  await expect(row(page, ids.d).getByTestId('cleanup-check')).toBeVisible();
});

test('listen plays a stored file from real IndexedDB', async ({ page }) => {
  const ids = await seed(page);
  await openHelper(page);
  await row(page, ids.a).getByTestId('cleanup-listen').click();
  const audio = row(page, ids.a).getByTestId('cleanup-audio');
  await expect(audio).toBeVisible();
  await expect(audio).toHaveAttribute('src', /^blob:/);
  // The browser could load the stored bytes (valid WAV); no assertion on actual sound output.
  await expect
    .poll(async () => audio.evaluate((el) => (el as HTMLAudioElement).readyState))
    .toBeGreaterThan(0);
  await row(page, ids.a).getByTestId('cleanup-listen').click();
  await expect(audio).toHaveCount(0);
});

test('nothing is deleted without confirmation; confirmed deletion frees space and persists', async ({
  page,
}) => {
  const ids = await seed(page);
  await openHelper(page);
  const unusedBefore = await helper(page).getByTestId('legend-unused').innerText();
  await expect(page.getByTestId('cleanup-delete')).toBeDisabled();

  await row(page, ids.a).getByTestId('cleanup-check').check();
  await expect(page.getByTestId('cleanup-delete')).toHaveText(/^Delete selected \(\d+\.\d+ MB\)$/);
  await page.getByTestId('cleanup-delete').click();
  await expect(page.getByTestId('cleanup-confirm')).toContainText('cannot be undone');
  // Cancel: still stored, still listed.
  await page.getByTestId('cleanup-confirm-no').click();
  await expect(row(page, ids.a)).toBeVisible();

  // Confirm: deleted for good.
  await page.getByTestId('cleanup-delete').click();
  await page.getByTestId('cleanup-confirm-yes').click();
  await expect(page.getByTestId('cleanup-message')).toContainText('Deleted 1 file,');
  await expect(page.getByTestId('cleanup-row')).toHaveCount(0);
  await expect(page.getByTestId('cleanup-empty')).toBeVisible();
  expect(await helper(page).getByTestId('legend-unused').innerText()).not.toBe(unusedBefore);

  // After a reload the file is gone, everything else is untouched.
  // The storage drawer is in the address: it is open again after a reload.
  await page.reload();
  await page.getByTestId('open-cleanup').click();
  await page.getByTestId('cleanup-tab-largest').click();
  const left = await page
    .getByTestId('cleanup-row')
    .evaluateAll((rows) => rows.map((r) => (r as HTMLElement).dataset.id));
  expect(left).toEqual([ids.d, ids.b, ids.c]);
});

test('used data cannot be deleted: not offered, and the store refuses it', async ({ page }) => {
  const ids = await seed(page);
  await openHelper(page);
  await page.getByTestId('cleanup-tab-largest').click();
  await expect(row(page, ids.b).locator('input[type="checkbox"]')).toHaveCount(0);
  // Directly through the store as well (same database as the app).
  await page.goto('e2e/harness/data.html');
  await page.waitForFunction(() => document.body.dataset.ready === 'yes');
  const code = await page.evaluate(async (id) => {
    const h = window.harness;
    const st = await h.openStorage({ indexedDB, name: 'mustrain' });
    return st.deleteData([id], { confirmed: true }).then(
      () => 'deleted',
      (e: unknown) => (h.isDataError(e) ? e.code : String(e)),
    );
  }, ids.b);
  expect(code).toBe('in-use');
});

test('the helper works at phone width in the other languages', async ({ page }) => {
  await seed(page);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('./');
  await page.getByTestId('first-lang-fr').click();
  await page.getByTestId('first-next').click();
  await page.getByTestId('first-done').click();
  await page.getByTestId('open-menu').click();
  await page.getByTestId('open-settings').click();
  await openDrawer(page, 'storage');
  await page.getByTestId('open-cleanup').click();
  await expect(page.locator('#cleanup-title')).toHaveText('Libérer de l’espace');
  await expect(page.getByTestId('cleanup-tab-unused')).toHaveText(
    'Inutilisé depuis plus d’un mois',
  );
  const overflow = await page.evaluate(() => {
    const d = document.querySelector('[data-testid="cleanup-helper"]') as HTMLElement;
    return d.scrollWidth - d.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(0);
});

for (const { lang, one, two } of [
  { lang: 'en', one: 'Delete 1 selected file,', two: 'Delete 2 selected files,' },
  {
    lang: 'fr',
    one: 'définitivement 1 fichier sélectionné,',
    two: 'définitivement 2 fichiers sélectionnés,',
  },
]) {
  test(`the delete confirmation has singular and plural forms (T37, ${lang})`, async ({
    page,
  }, testInfo) => {
    const ids = await seed(page);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('./');
    await page.getByTestId(`first-lang-${lang}`).click();
    await page.getByTestId('first-next').click();
    await page.getByTestId('first-done').click();
    await page.getByTestId('open-menu').click();
    await page.getByTestId('open-settings').click();
    await openDrawer(page, 'storage');
    await page.getByTestId('open-cleanup').click();
    await page.getByTestId('cleanup-tab-largest').click();

    const confirm = page.getByTestId('cleanup-confirm');
    const shoot = async (text: string, count: number) => {
      await page.getByTestId('cleanup-delete').click();
      await expect(confirm).toContainText(text);
      await confirm.scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath(`t37-confirm-${lang}-${count}.png`) });
      await page.getByTestId('cleanup-confirm-no').click();
    };
    await row(page, ids.a).getByTestId('cleanup-check').check();
    await shoot(one, 1);
    await row(page, ids.c).getByTestId('cleanup-check').check();
    await shoot(two, 2);
  });
}
