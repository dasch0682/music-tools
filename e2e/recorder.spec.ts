import { expect, test } from '@playwright/test';
import { startApp } from './helpers';

/**
 * Recorder (T23) in a real browser: Chromium's fake microphone, real MediaRecorder, real
 * IndexedDB and hash worker. Also reports which recording types this Chromium supports
 * (SPEC §13 D14: per-browser support is measured, not assumed).
 */
test.use({
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  },
  permissions: ['microphone'],
});

test('records a take, keeps it after a reload, plays it back and downloads it', async ({
  page,
}, testInfo) => {
  await startApp(page);
  const support = await page.evaluate(() =>
    [
      'audio/webm;codecs=opus',
      'audio/ogg;codecs=opus',
      'audio/mp4;codecs=mp4a.40.2',
      'audio/mp4',
    ].map((type) => `${type}: ${MediaRecorder.isTypeSupported(type)}`),
  );
  testInfo.annotations.push({
    type: 'MediaRecorder.isTypeSupported',
    description: support.join('; '),
  });
  console.log(`[T23] ${await page.evaluate(() => navigator.userAgent)}\n  ${support.join('\n  ')}`);

  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Recorder' }).click();
  await expect(page.getByTestId('recorder-takes-empty')).toBeVisible();

  await page.getByTestId('recorder-toggle').click();
  await expect(page.getByTestId('recorder-status')).toContainText('Recording');
  await page.waitForTimeout(2200);
  await page.getByTestId('recorder-toggle').click();
  await expect(page.getByTestId('recorder-notice')).toHaveText('Saved as “Take 1”.');
  await expect(page.getByTestId('recorder-take')).toHaveCount(1);
  await expect(page.getByTestId('recorder-take-duration')).toHaveText(/0:0[2-3]/);

  // Stored for real: a reload lists it again (IndexedDB), with its audio as a content id.
  await page.reload();
  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Recorder' }).click();
  await expect(page.getByTestId('recorder-take')).toHaveCount(1);
  await page.getByTestId('recorder-take').click();
  await expect(page.getByTestId('player-play')).toBeVisible();
  await page.getByTestId('player-play').click();
  await expect(page.getByTestId('player-play')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('player-play').click();

  const download = page.waitForEvent('download');
  await page.getByTestId('recorder-download').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^Take 1\.(webm|ogg|m4a)$/);
  testInfo.annotations.push({ type: 'export file', description: file.suggestedFilename() });

  // The storage meter counts the take as used data.
  await expect(page.getByTestId('recorder-meter')).toBeAttached();
  await expect(page.getByTestId('bar-used')).not.toHaveAttribute('style', /flex-basis: 0\.00%/);
});
