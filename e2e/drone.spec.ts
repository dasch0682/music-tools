import { expect, test } from '@playwright/test';
import { startApp } from './helpers';

/**
 * Drone in a real browser (T20). Oscillators are recorded by wrapping `OscillatorNode.start`
 * and `stop` (real Web Audio; nothing is heard in CI).
 */
test.use({
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: ['--autoplay-policy=no-user-gesture-required'],
  },
});

test('drone sounds the picked note with its sound type and stops on leaving the tab', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const log = { started: [] as { hz: number; type: string }[], stopped: 0 };
    (window as unknown as { droneLog: typeof log }).droneLog = log;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      log.started.push({ hz: this.frequency.value, type: this.type });
      return start.call(this, when);
    };
    const stop = OscillatorNode.prototype.stop;
    OscillatorNode.prototype.stop = function (this: OscillatorNode, when?: number) {
      log.stopped++;
      return stop.call(this, when);
    };
  });
  await startApp(page);
  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Drone' }).click();
  await expect(page.getByTestId('drone')).toBeVisible();

  await page.getByTestId('drone-note').selectOption({ label: 'D' });
  await page.getByTestId('drone-octave').selectOption('3');
  await page.getByTestId('drone-sound').selectOption('reed');
  await expect(page.getByTestId('drone-frequency')).toHaveText('D3 · 146.8 Hz');
  await page.getByTestId('drone-toggle').click();
  await expect(page.getByTestId('drone-status')).toHaveText('Playing D3');

  const read = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            droneLog: { started: { hz: number; type: string }[]; stopped: number };
          }
        ).droneLog,
    );
  const log = await read();
  expect(log.started).toHaveLength(1);
  expect(log.started[0]?.hz).toBeCloseTo(146.83, 1);
  expect(log.started[0]?.type).toBe('custom');
  expect(log.stopped).toBe(0);

  // Leaving the tab stops the drone; the picked note is remembered.
  await page.getByRole('tab', { name: 'Metronome' }).click();
  await expect.poll(async () => (await read()).stopped).toBe(1);
  await page.getByRole('tab', { name: 'Drone' }).click();
  await expect(page.getByTestId('drone-status')).toHaveText('Pick a note and tap Play');
  await expect(page.getByTestId('drone-frequency')).toHaveText('D3 · 146.8 Hz');
});
