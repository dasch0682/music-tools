import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { registerAppSettings } from '../../../appSettings';
import { createToolRegistry, type MiniContext } from '../../../core/tools';
import { allTables, createTranslate } from '../../../core/i18n';
import { a4Setting } from '../../../core/music';
import { createSettingsEngine } from '../../../core/settings';
import { droneTool } from '../index';
import { fadeOutSetting, noteSetting, octaveSetting } from '../settings';
import { droneAudio, masterOf, type DroneAudio } from '../fakeAudio.test-helpers';
import MiniDrone from './MiniDrone.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

const scope = { preset: 'p1', tool: 'drone' };

function render(audio?: DroneAudio, language = 'en') {
  const settings = createSettingsEngine();
  const registry = createToolRegistry();
  registry.register(droneTool);
  registerAppSettings(settings, registry);
  const ctx: MiniContext = {
    toolId: 'drone',
    hostId: 'metronome',
    scope,
    t: createTranslate(() => language, allTables),
    language,
    settings,
    audio,
  };
  const props = $state({ ctx, hostPlaying: false });
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(MiniDrone, { target, props });
  flushSync();
  return {
    settings,
    host: (playing: boolean) => {
      props.hostPlaying = playing;
      flushSync();
    },
  };
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const must = <T,>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('missing element');
  return v;
};
const text = (id: string) => q(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const press = (id: string) => {
  must(q(id)).click();
  flushSync();
};
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
  flushSync();
};
const sounding = (audio: DroneAudio) =>
  audio.oscillators.filter((o) => o.startedAt !== null && o.stoppedAt === null);

describe('MiniDrone', () => {
  it('shows the note and an on/off switch that starts off', () => {
    render();
    expect((must(q('mini-drone-note')) as HTMLSelectElement).value).toBe('9');
    expect(text('mini-drone-target')).toBe('A3 · 220.0 Hz');
    expect(q('mini-drone-toggle')?.getAttribute('aria-pressed')).toBe('false');
    expect(text('mini-drone-toggle')).toBe('Drone: Off');
  });

  it('stays silent while off, even when the host plays', async () => {
    const audio = droneAudio();
    const { host } = render(audio);
    host(true);
    await settle();
    expect(audio.oscillators).toHaveLength(0);
  });

  it('when on, sounds while the host plays and fades out with it', async () => {
    const audio = droneAudio();
    const { settings, host } = render(audio);
    await settings.set(fadeOutSetting, 'tool', 2, scope);
    press('mini-drone-toggle');
    expect(text('mini-drone-toggle')).toBe('Drone: On');
    expect(audio.oscillators).toHaveLength(0);
    host(true);
    await settle();
    expect(sounding(audio)).toHaveLength(1);
    expect(audio.oscillators[0]?.frequency.value).toBeCloseTo(220, 6);
    audio.time = 5;
    host(false);
    expect(must(masterOf(audio)).gain.events.at(-1)).toEqual({ kind: 'ramp', value: 0, time: 7 });
    expect(audio.oscillators[0]?.stoppedAt).toBe(7);
  });

  it('switching on while the host plays starts at once; off stops', async () => {
    const audio = droneAudio();
    const { host } = render(audio);
    host(true);
    press('mini-drone-toggle');
    await settle();
    expect(sounding(audio)).toHaveLength(1);
    press('mini-drone-toggle');
    expect(sounding(audio)).toHaveLength(0);
  });

  it("leaving the host tab stops the drone at once (audio.onStop on the host's id)", async () => {
    const audio = droneAudio();
    const { host } = render(audio);
    press('mini-drone-toggle');
    host(true);
    await settle();
    audio.stop('metronome');
    expect(audio.oscillators[0]?.stoppedAt).toBeLessThan(1.1);
  });

  it("the note is the Drone's setting, saved at its tool level, and follows the cascade", async () => {
    const audio = droneAudio();
    const { settings, host } = render(audio, 'fr');
    const note = must(q('mini-drone-note')) as HTMLSelectElement;
    note.value = '2';
    note.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(settings.get(noteSetting, scope)).toBe(2);
    await settings.set(octaveSetting, 'tool', 4, scope);
    flushSync();
    expect(text('mini-drone-target')).toBe('Ré4 · 293.7 Hz');
    press('mini-drone-toggle');
    host(true);
    await settle();
    expect(audio.oscillators[0]?.frequency.value).toBeCloseTo(293.66, 1);
    // A changed note reaches the sounding drone.
    await settings.set(a4Setting, 'app', 442, {});
    flushSync();
    expect(audio.oscillators[0]?.frequency.value).toBeCloseTo(293.66 * (442 / 440), 1);
  });
});
