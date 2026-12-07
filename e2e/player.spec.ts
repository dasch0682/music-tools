import { expect, test, type Page } from '@playwright/test';

/**
 * Shared Player (T22) in a real browser: real media element and Web Audio decoding, on the
 * e2e-only harness page (`e2e/harness/player.html`) with the in-memory store.
 */
async function openHarness(page: Page) {
  await page.goto('e2e/harness/player.html');
  await page.waitForFunction(() => document.body.dataset.ready === 'yes');
}

test.beforeEach(async ({ page }) => openHarness(page));

test('stored data: decoded waveform, seek by click, speed with pitch kept', async ({ page }) => {
  await page.evaluate(() => window.player.showStored(4));
  const wave = page.getByTestId('player-waveform');
  await expect(wave.locator('rect.bar')).toHaveCount(200);
  await expect(page.getByTestId('player-time')).toHaveText('0:00 / 0:04');

  const box = await wave.boundingBox();
  if (!box) throw new Error('no waveform box');
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
  await expect.poll(() => page.evaluate(() => window.player.media().currentTime)).toBeCloseTo(2, 1);

  await page.getByTestId('player-speed').fill('0.5');
  const media = await page.evaluate(() => {
    const m = window.player.media();
    return { rate: m.playbackRate, keeps: m.preservesPitch, has: 'preservesPitch' in m };
  });
  expect(media).toEqual({ rate: 0.5, keeps: true, has: true });
  await expect(page.getByTestId('player-pitch-note')).toHaveCount(0);
});

test('picked file: plays and loops between A and B', async ({ page }) => {
  await page.evaluate(() => window.player.showFile(3));
  await expect(page.getByTestId('player-waveform').locator('rect.bar')).toHaveCount(200);
  const setAt = async (time: number) =>
    page.evaluate((t) => {
      window.player.media().currentTime = t;
      window.player.media().dispatchEvent(new Event('timeupdate'));
    }, time);
  await setAt(0.5);
  await page.getByTestId('player-set-a').click();
  await setAt(1);
  await page.getByTestId('player-set-b').click();
  await page.getByTestId('player-loop').click();
  await page.getByTestId('player-play').click();
  await expect(page.getByTestId('player-play')).toHaveAttribute('aria-pressed', 'true');
  // Played for well over the loop length: still inside A–B (it jumped back at B).
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({
    t: window.player.media().currentTime,
    paused: window.player.media().paused,
  }));
  expect(r.paused).toBe(false);
  expect(r.t).toBeGreaterThanOrEqual(0.5);
  expect(r.t).toBeLessThan(1.1);
  expect(await page.evaluate(async () => (await window.player.storage.listData()).length)).toBe(0);
});

test('save loop as new clip: new id, original unchanged', async ({ page }) => {
  const srcId = await page.evaluate(() => window.player.showStored(2));
  await expect(page.getByTestId('player-waveform').locator('rect.bar')).toHaveCount(200);
  await page.evaluate(() => {
    window.player.media().currentTime = 0.5;
    window.player.media().dispatchEvent(new Event('timeupdate'));
  });
  await page.getByTestId('player-set-a').click();
  await page.evaluate(() => {
    window.player.media().currentTime = 1.5;
    window.player.media().dispatchEvent(new Event('timeupdate'));
  });
  await page.getByTestId('player-set-b').click();
  await page.getByTestId('player-save-loop').click();
  await expect(page.getByTestId('player-saved')).toBeVisible();
  const r = await page.evaluate(async (src) => {
    const st = window.player.storage;
    await st.whenSettled();
    const newId = await st.finalId(window.player.saved[0] ?? '');
    return {
      different: newId !== (await st.finalId(src)),
      srcSize: (await st.dataInfo(src))?.size,
      newSize: (await st.dataInfo(newId))?.size,
      count: (await st.listData()).length,
    };
  }, srcId);
  // 2 s and 1 s of mono 16-bit audio at the decoder's 44.1 kHz (the source is 8 kHz).
  expect(r.different).toBe(true);
  expect(r.srcSize).toBe(44 + 2 * 8000 * 2);
  expect(Math.abs((r.newSize ?? 0) - (44 + 44100 * 2))).toBeLessThan(44100 * 2 * 0.02);
  expect(r.count).toBe(2);
});
