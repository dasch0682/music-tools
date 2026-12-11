import { expect, test, type Page } from '@playwright/test';
import { startApp } from './helpers';

/**
 * Mini strips in a real browser (T21): click in Drone, drone in Metronome. Oscillators are
 * recorded by wrapping `OscillatorNode.start` and `stop` (real Web Audio; nothing is heard in CI).
 * Clicks are short `sine` blips (default beep sound); the drone's default organ sound is a
 * `custom` periodic wave.
 */
test.use({
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: ['--autoplay-policy=no-user-gesture-required'],
  },
});

interface Log {
  started: { hz: number; type: string }[];
  stopped: number;
}

async function record(page: Page) {
  await page.addInitScript(() => {
    const log = { started: [] as { hz: number; type: string }[], stopped: 0 };
    (window as unknown as { oscLog: typeof log }).oscLog = log;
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
}
const read = (page: Page) => page.evaluate(() => (window as unknown as { oscLog: Log }).oscLog);
const clicks = async (page: Page) => (await read(page)).started.filter((o) => o.type === 'sine');
const drones = async (page: Page) => (await read(page)).started.filter((o) => o.type === 'custom');

test('Drone tab: the mini click strip clicks along with Play when on', async ({ page }) => {
  await record(page);
  await startApp(page);
  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Drone' }).click();
  await expect(page.getByTestId('mini-click')).toBeVisible();

  // Off: Play sounds the drone only.
  await page.getByTestId('drone-toggle').click();
  await expect(page.getByTestId('drone-status')).toHaveText('Playing A3');
  await page.waitForTimeout(600);
  expect(await drones(page)).toHaveLength(1);
  expect(await clicks(page)).toHaveLength(0);
  await page.getByTestId('drone-toggle').click();

  // On, with tempo and meter from the strip: Play starts both; Stop stops both.
  await page.getByTestId('mini-click-tempo').fill('200');
  await page.getByTestId('mini-click-tempo').press('Enter');
  await page.getByTestId('mini-click-beats').selectOption('3');
  await page.getByTestId('mini-click-toggle').click();
  await expect(page.getByTestId('mini-click-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('drone-toggle').click();
  await expect.poll(async () => (await clicks(page)).length).toBeGreaterThan(3);
  expect(await drones(page)).toHaveLength(2);
  // Loud first beat (1760 Hz) then normal beats (1320 Hz) in 3/4.
  const heard = (await clicks(page)).slice(0, 4).map((c) => c.hz);
  expect(heard).toEqual([1760, 1320, 1320, 1760]);
  await page.getByTestId('drone-toggle').click();
  await page.waitForTimeout(300);
  const after = (await clicks(page)).length;
  await page.waitForTimeout(800);
  expect((await clicks(page)).length).toBe(after);

  // The strip writes the Metronome's own settings.
  await page.getByRole('tab', { name: 'Metronome' }).click();
  await expect(page.getByTestId('metronome-tempo')).toHaveValue('200');
  await expect(page.getByTestId('metronome-beats')).toHaveValue('3');
});

test('Metronome tab: the mini drone strip sounds with Start and stops on leaving', async ({
  page,
}) => {
  await record(page);
  await startApp(page);
  await page.getByTestId('launch-all').click();
  await page.getByRole('tab', { name: 'Metronome' }).click();
  // The drone strip sits in the Metronome's Advanced settings panel (T34).
  await page.getByTestId('advanced-open').click();
  await expect(page.getByTestId('mini-drone')).toBeVisible();

  await page.getByTestId('mini-drone-note').selectOption({ label: 'D' });
  await expect(page.getByTestId('mini-drone-target')).toHaveText('D3 · 146.8 Hz');
  await page.getByTestId('mini-drone-toggle').click();
  await page.getByTestId('advanced-close').click();
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('metronome-status')).toHaveText('Playing');
  await expect.poll(async () => (await drones(page)).length).toBe(1);
  expect((await drones(page))[0]?.hz).toBeCloseTo(146.83, 1);
  await expect.poll(async () => (await clicks(page)).length).toBeGreaterThan(0);

  // Leaving the tab stops the click and the drone.
  const before = (await read(page)).stopped;
  await page.getByRole('tab', { name: 'Drone' }).click();
  await expect.poll(async () => (await read(page)).stopped).toBeGreaterThan(before);
  await page.waitForTimeout(300);
  const after = (await read(page)).started.length;
  await page.waitForTimeout(800);
  expect((await read(page)).started.length).toBe(after);
  // The note picked in the strip is the Drone's note.
  await expect(page.getByTestId('drone-frequency')).toHaveText('D3 · 146.8 Hz');
});
