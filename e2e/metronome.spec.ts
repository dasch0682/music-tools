import { expect, test } from '@playwright/test';
import { closeAdvanced, openAdvanced, startApp } from './helpers';

/**
 * Metronome in a real browser (T18). Clicks are recorded by wrapping `OscillatorNode.start`
 * (real Web Audio; nothing is heard in CI): their audio-clock times must be exactly one beat
 * apart, which is what the look-ahead scheduler guarantees.
 */
test.use({
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: ['--autoplay-policy=no-user-gesture-required'],
  },
});

test('metronome schedules clicks one beat apart, with accents and count-in', async ({ page }) => {
  await page.addInitScript(() => {
    const clicks: { when: number; hz: number }[] = [];
    (window as unknown as { clicks: typeof clicks }).clicks = clicks;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      clicks.push({ when: when ?? 0, hz: this.frequency.value });
      return start.call(this, when);
    };
  });
  await startApp(page);
  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Metronome' }).click();
  await expect(page.getByTestId('metronome')).toBeVisible();

  // 7/8 at 240 BPM, beat 2 off.
  await page.getByTestId('metronome-beats').selectOption('7');
  await page.getByTestId('metronome-unit').selectOption('8');
  await page.getByTestId('metronome-tempo').fill('240');
  await page.getByTestId('metronome-tempo').press('Enter');
  await openAdvanced(page);
  await expect(page.getByTestId('metronome-beat')).toHaveCount(7);
  await page.getByTestId('metronome-beat').nth(1).click();
  await page.getByTestId('metronome-beat').nth(1).click();
  await expect(page.getByTestId('metronome-beat').nth(1)).toHaveAttribute('data-accent', 'off');
  await page.getByTestId('metronome-count-in').selectOption('1');
  await closeAdvanced(page);

  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('metronome-status')).toHaveText('Count-in…');
  await expect(page.getByTestId('metronome-status')).toHaveText('Playing', { timeout: 5000 });
  await page.waitForTimeout(1500);
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('metronome-status')).toHaveText('Tap Start');

  const clicks = await page.evaluate(
    () => (window as unknown as { clicks: { when: number; hz: number }[] }).clicks,
  );
  // 7 count-in clicks, then bar 0: loud, (off: no oscillator), normal, …
  expect(clicks.length).toBeGreaterThan(10);
  const gaps = clicks.slice(1, 7).map((c, i) => c.when - (clicks[i]?.when ?? 0));
  gaps.forEach((g) => expect(g).toBeCloseTo(0.25, 6));
  // After the count-in: bar 0 beat 0 at 7 beats, then beat 2 at 9 beats (beat 1 is off).
  const first = clicks[0]?.when ?? 0;
  expect((clicks[7]?.when ?? 0) - first).toBeCloseTo(7 * 0.25, 6);
  expect((clicks[8]?.when ?? 0) - first).toBeCloseTo(9 * 0.25, 6);
  expect(clicks[7]?.hz).toBeGreaterThan(clicks[8]?.hz ?? Infinity);
});

test('metronome subdivisions with swing, click sound and silent mode (T19)', async ({ page }) => {
  await page.addInitScript(() => {
    const clicks: { when: number; hz: number; type: string }[] = [];
    (window as unknown as { clicks: typeof clicks }).clicks = clicks;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      clicks.push({ when: when ?? 0, hz: this.frequency.value, type: this.type });
      return start.call(this, when);
    };
  });
  await startApp(page);
  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Metronome' }).click();
  await expect(page.getByTestId('metronome')).toBeVisible();

  // 120 BPM, swung eighths (2:1 ≈ 67 %), wood sound.
  await openAdvanced(page);
  await page.getByTestId('metronome-subdivision').selectOption('eighths');
  await page.getByTestId('metronome-swing').fill('67');
  await page.getByTestId('metronome-sound').selectOption('wood');
  await closeAdvanced(page);
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('metronome-status')).toHaveText('Playing');
  await expect(page.getByTestId('metronome-pulse')).not.toHaveAttribute('data-beat', '');
  await page.waitForTimeout(1200);
  await page.getByTestId('metronome-toggle').click();
  const read = () =>
    page.evaluate(
      () => (window as unknown as { clicks: { when: number; hz: number; type: string }[] }).clicks,
    );
  const clicks = await read();
  expect(clicks.length).toBeGreaterThan(4);
  clicks.forEach((c) => expect(c.type).toBe('triangle'));
  const first = clicks[0]?.when ?? 0;
  const at = clicks.slice(0, 4).map((c) => c.when - first);
  [0, 0.335, 0.5, 0.835].forEach((t, i) => expect(at[i]).toBeCloseTo(t, 6));
  // The subdivision click is lower than the beat.
  expect(clicks[1]?.hz).toBeLessThan(clicks[0]?.hz ?? 0);

  // Silent mode: the visual beat runs, no oscillator starts.
  await openAdvanced(page);
  await page.getByTestId('metronome-silent').check();
  await closeAdvanced(page);
  const before = (await read()).length;
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('metronome-status')).toHaveText('Playing');
  await expect(page.getByTestId('metronome-pulse')).toHaveAttribute('data-beat', '2');
  await page.getByTestId('metronome-toggle').click();
  expect((await read()).length).toBe(before);
});

test('metronome tap tempo and settings survive a reload', async ({ page }) => {
  await startApp(page);
  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Metronome' }).click();
  const tap = page.getByTestId('metronome-tap');
  for (let i = 0; i < 4; i++) {
    await tap.click();
    await page.waitForTimeout(500);
  }
  const tempo = Number(await page.getByTestId('metronome-tempo').inputValue());
  // Taps 500 ms apart ≈ 120 BPM; the real click timing in a browser is not exact.
  expect(tempo).toBeGreaterThan(100);
  expect(tempo).toBeLessThan(130);
  await page.getByTestId('metronome-beats').selectOption('5');
  // Writes are persisted asynchronously: wait until the beat count is stored before reloading.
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
                  (all.result as { entry?: { id?: string; value?: unknown } }[]).some(
                    (i) => i.entry?.id === 'metronome.beats' && i.entry.value === 5,
                  ),
                );
              };
            };
          }),
      ),
    )
    .toBe(true);
  await page.reload();
  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Metronome' }).click();
  await expect(page.getByTestId('metronome-beat')).toHaveCount(5);
  await expect(page.getByTestId('metronome-tempo')).toHaveValue(String(tempo));
});
