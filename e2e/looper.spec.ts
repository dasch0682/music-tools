import { expect, test, type Page } from '@playwright/test';
import { startApp } from './helpers';

/**
 * Looper (T24) in the real app: file import through the file chooser, real IndexedDB and hash
 * worker, real media element (A–B loop, speed with pitch kept). Video files are not tested here
 * (no sample video in the repo): whether each browser plays a video's audio track in an audio
 * element is not verified.
 */

/** A mono 16-bit PCM WAV of `seconds` of a 440 Hz tone at 8 kHz. */
function wav(seconds: number): Buffer {
  const rate = 8000;
  const frames = rate * seconds;
  const buf = Buffer.alloc(44 + frames * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + frames * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 8000), 44 + i * 2);
  }
  return buf;
}

async function openLooper(page: Page) {
  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Looper' }).click();
}

test('imports a file, keeps it after a reload, loops A–B and slows down with pitch kept', async ({
  page,
}) => {
  await startApp(page);
  await openLooper(page);
  await expect(page.getByTestId('looper-tracks-empty')).toBeVisible();

  await page.getByTestId('looper-import-input').setInputFiles({
    name: 'backing_track.wav',
    mimeType: 'audio/wav',
    buffer: wav(4),
  });
  await expect(page.getByTestId('looper-notice')).toHaveText('Imported “backing track”.');
  await expect(page.getByTestId('looper-track')).toHaveCount(1);

  // The same file again: stored once, listed once.
  await page.getByTestId('looper-import-input').setInputFiles({
    name: 'copy.wav',
    mimeType: 'audio/wav',
    buffer: wav(4),
  });
  await expect(page.getByTestId('looper-notice')).toHaveAttribute('data-kind', 'existing');
  await expect(page.getByTestId('looper-track')).toHaveCount(1);

  // Stored for real: a reload lists it again (IndexedDB).
  await page.reload();
  await openLooper(page);
  await expect(page.getByTestId('looper-track')).toHaveCount(1);
  await page.getByTestId('looper-track').click();
  await expect(page.getByTestId('player-time')).toHaveText('0:00 / 0:04');

  // Slow down, pitch kept (browser time-stretching).
  await page.getByTestId('player-speed').fill('0.5');
  const media = await page.evaluate(() => {
    const m = document.querySelector('audio') as HTMLAudioElement;
    return { rate: m.playbackRate, keeps: m.preservesPitch };
  });
  expect(media).toEqual({ rate: 0.5, keeps: true });

  // A–B loop: past B, playback jumps back to A.
  const setAt = (time: number) =>
    page.evaluate((t) => {
      const m = document.querySelector('audio') as HTMLAudioElement;
      m.currentTime = t;
      m.dispatchEvent(new Event('timeupdate'));
    }, time);
  await setAt(1);
  await page.getByTestId('player-set-a').click();
  await setAt(2);
  await page.getByTestId('player-set-b').click();
  await page.getByTestId('player-loop').click();
  await page.getByTestId('player-play').click();
  await expect(page.getByTestId('player-play')).toHaveAttribute('aria-pressed', 'true');
  await setAt(2.5);
  await expect
    .poll(() =>
      page.evaluate(() => (document.querySelector('audio') as HTMLAudioElement).currentTime),
    )
    .toBeLessThan(2);
  await page.getByTestId('player-play').click();
});

test('refuses an import over the per-file limit before storing anything', async ({ page }) => {
  await startApp(page);
  await openLooper(page);
  // Default limit 5 MB per file (SPEC §13 D14); 330 s of 8 kHz 16-bit WAV is about 5.3 MB.
  await page.getByTestId('looper-import-input').setInputFiles({
    name: 'long.wav',
    mimeType: 'audio/wav',
    buffer: wav(330),
  });
  await expect(page.getByTestId('looper-notice')).toHaveAttribute('data-kind', 'fileLimit');
  await expect(page.getByTestId('looper-tracks-empty')).toBeVisible();
});
