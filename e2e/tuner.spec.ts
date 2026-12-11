import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { startApp } from './helpers';

/**
 * Tuner Listen mode in a real browser (T15). Chromium's fake microphone plays a generated WAV
 * file (a 220 Hz string-like tone, A3), so no audio device is needed in CI.
 */
function wav(frequency: number, seconds: number, rate = 48000): Buffer {
  const n = Math.round(seconds * rate);
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let k = 1; k <= 8; k++) v += Math.sin((2 * Math.PI * frequency * k * i) / rate) / k;
    data.writeInt16LE(Math.round(v * 0.25 * 32767 * 0.5), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const file = join(mkdtempSync(join(tmpdir(), 'mustrain-tuner-')), 'a3.wav');
writeFileSync(file, wav(220, 3));

test.use({
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${file}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  },
  permissions: ['microphone'],
});

test('tuner listens to the microphone and shows note, needle and cents', async ({ page }) => {
  await startApp(page);
  await page.getByTestId('launch-all').click();
  await expect(page.getByRole('tab', { name: 'Tuner' })).toBeVisible();
  await expect(page.getByTestId('tuner-needle')).toBeVisible();
  await page.getByTestId('tuner-toggle').click();
  await expect(page.getByTestId('tuner-note')).toHaveText('A3', { timeout: 10_000 });
  await expect(page.getByTestId('tuner-cents')).toContainText(/22\d\.\d Hz/);
  // A4 in the Advanced settings panel applies to the running reading (T34): 220 Hz is flat at 442.
  await page.getByTestId('advanced-open').click();
  await page.getByTestId('tuner-a4').selectOption('442');
  await page.getByTestId('advanced-close').click();
  await expect(page.getByTestId('tuner-cents')).toContainText(/^\s*−\d+ cents/);
  await expect(page.getByTestId('tuner-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('tuner-toggle').click();
  await expect(page.getByTestId('tuner-note')).toHaveText('–');
});

test('tuner string preset shows the target strings and the detected one', async ({ page }) => {
  await startApp(page);
  await page.getByTestId('launch-all').click();
  await page.getByTestId('tuner-tuning').selectOption('cello');
  const strings = page.getByTestId('tuner-string');
  await expect(strings).toHaveText(['C2', 'G2', 'D3', 'A3']);
  await page.getByTestId('tuner-toggle').click();
  await expect(page.locator('[data-testid="tuner-string"][aria-current="true"]')).toHaveText('A3', {
    timeout: 10_000,
  });
  await expect(page.getByTestId('tuner-detected')).toHaveText('Nearest string: A3');
});

test('tuner Play mode sounds the picked note, separate from Listen', async ({ page }) => {
  // Record oscillators started by the page (real Web Audio; nothing is heard in CI).
  await page.addInitScript(() => {
    const started: number[] = [];
    (window as unknown as { started: number[] }).started = started;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      started.push(this.frequency.value);
      return start.call(this, when);
    };
  });
  await startApp(page);
  await page.getByTestId('launch-all').click();
  await page.getByTestId('tuner-mode-play').click();
  await expect(page.getByTestId('tuner-toggle')).toHaveCount(0);
  await page.getByTestId('tuner-play-note').selectOption({ label: 'E' });
  await page.getByTestId('tuner-play-octave').selectOption('2');
  await expect(page.getByTestId('tuner-play-frequency')).toHaveText('E2 · 82.4 Hz');
  await page.getByTestId('tuner-play-toggle').click();
  await expect(page.getByTestId('tuner-status')).toHaveText('Playing E2');
  const started = await page.evaluate(() => (window as unknown as { started: number[] }).started);
  expect(started).toHaveLength(1);
  expect(started[0]).toBeCloseTo(82.41, 1);
  await page.getByTestId('tuner-mode-listen').click();
  await expect(page.getByTestId('tuner-play')).toHaveCount(0);
  await expect(page.getByTestId('tuner-status')).toHaveText('Tap Listen and play a note');
});
