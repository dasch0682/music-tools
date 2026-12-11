import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { registerAppSettings } from '../../appSettings';
import {
  createToolFeatures,
  createToolRegistry,
  type MiniStrip,
  type ToolContext,
} from '../../core/tools';
import TestMini from '../../core/tools/TestMini.svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { a4Setting, transpositionSetting } from '../../core/music';
import { createSettingsEngine } from '../../core/settings';
import Drone from './Drone.svelte';
import { droneTool } from './index';
import { volumeGain } from './player';
import {
  fadeInSetting,
  fadeOutSetting,
  noteSetting,
  octaveSetting,
  soundSetting,
  volumeSetting,
} from './settings';
import { droneAudio, masterOf, type DroneAudio } from './fakeAudio.test-helpers';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

const scope = { tool: 'drone' };

function render(
  opts: { audio?: DroneAudio; language?: string; mini?: (id: string) => MiniStrip | undefined } = {},
) {
  const settings = createSettingsEngine();
  const registry = createToolRegistry();
  registry.register(droneTool);
  registerAppSettings(settings, registry);
  let handler: ((id: string) => void) | undefined;
  const ctx: ToolContext = {
    toolId: 'drone',
    scope,
    mode: undefined,
    setMode: () => undefined,
    features: createToolFeatures(settings, droneTool, scope),
    onAction: (h) => {
      handler = h;
      return () => (handler = undefined);
    },
    t: createTranslate(() => opts.language ?? 'en', allTables),
    language: opts.language ?? 'en',
    settings,
    audio: opts.audio,
    ...(opts.mini ? { mini: opts.mini } : {}),
  };
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(Drone, { target, props: { ctx } });
  flushSync();
  return { settings, action: (id: string) => (handler?.(id), flushSync()) };
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const must = <T,>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('missing element');
  return v;
};
const text = (id: string) => q(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const choose = (id: string, value: string) => {
  const el = must(q(id)) as HTMLSelectElement;
  el.value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
};
const enter = (id: string, value: string, event = 'change') => {
  const el = must(q(id)) as HTMLInputElement;
  el.value = value;
  el.dispatchEvent(new Event(event, { bubbles: true }));
  flushSync();
};
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
  flushSync();
};
const optionLabels = (id: string) =>
  Array.from((must(q(id)) as HTMLSelectElement).options).map((o) => o.textContent?.trim());

describe('Drone', () => {
  it('shows note, sound and volume as basics; fades and reference under More', () => {
    render();
    const more = must(q('more'));
    for (const id of ['drone-note', 'drone-octave', 'drone-sound', 'drone-volume']) {
      expect(q(id), id).not.toBeNull();
      expect(more.contains(q(id)), id).toBe(false);
    }
    for (const id of ['drone-fade-in', 'drone-fade-out', 'drone-reference']) {
      expect(more.contains(q(id)), id).toBe(true);
    }
    expect(text('drone-frequency')).toBe('A3 · 220.0 Hz');
    expect(text('drone-status')).toBe('Pick a note and tap Play');
  });

  it('picks note + octave, saved at the tool level, named in the language', () => {
    const { settings } = render({ language: 'fr' });
    expect(optionLabels('drone-note').slice(0, 3)).toEqual(['Do', 'Do♯', 'Ré']);
    choose('drone-note', '2');
    choose('drone-octave', '4');
    expect(settings.get(noteSetting, scope)).toBe(2);
    expect(settings.get(octaveSetting, scope)).toBe(4);
    expect(text('drone-frequency')).toBe('Ré4 · 293.7 Hz');
  });

  it('the picker follows the transposition: notes are written, the sound is concert', async () => {
    const { settings } = render();
    await settings.set(transpositionSetting, 'app', 'Bb', {});
    choose('drone-note', '0');
    choose('drone-octave', '4');
    flushSync();
    // Written C4 on a B♭ instrument sounds concert B♭3 (233.1 Hz).
    expect(text('drone-frequency')).toBe('C4 · 233.1 Hz');
    expect(text('drone-reference')).toContain('B♭ instrument');
  });

  it('uses A4 and temperament from the cascade', async () => {
    const audio = droneAudio();
    const { settings } = render({ audio });
    await settings.set(a4Setting, 'app', 442, {});
    flushSync();
    expect(text('drone-frequency')).toBe('A3 · 221.0 Hz');
    expect(text('drone-reference')).toBe(
      'A4 = 442 Hz · Equal temperament · Concert pitch (C)',
    );
    must(q('drone-toggle')).click();
    await settle();
    expect(audio.oscillators[0]?.frequency.value).toBeCloseTo(221, 6);
    // A change of reference reaches the sounding drone.
    await settings.set(a4Setting, 'app', 440, {});
    flushSync();
    expect(audio.oscillators[0]?.frequency.value).toBeCloseTo(220, 6);
  });

  it('plays the chosen sound type and switches it while sounding', async () => {
    const audio = droneAudio();
    const { settings } = render({ audio });
    expect(optionLabels('drone-sound')).toEqual(['Sine', 'Organ', 'Strings', 'Reed']);
    choose('drone-sound', 'sine');
    expect(settings.get(soundSetting, scope)).toBe('sine');
    must(q('drone-toggle')).click();
    await settle();
    expect(text('drone-status')).toBe('Playing A3');
    expect(audio.oscillators[0]?.type).toBe('sine');
    choose('drone-sound', 'strings');
    expect(audio.oscillators).toHaveLength(2);
    expect(audio.oscillators[1]?.type).toBe('sawtooth');
  });

  it('volume and fade in/out are saved and used', async () => {
    const audio = droneAudio();
    const { settings, action } = render({ audio });
    enter('drone-volume', '40', 'input');
    enter('drone-fade-in', '2');
    enter('drone-fade-out', '3.04');
    expect(settings.get(volumeSetting, scope)).toBe(40);
    expect(settings.get(fadeInSetting, scope)).toBe(2);
    expect(settings.get(fadeOutSetting, scope)).toBe(3);
    action('toggle');
    await settle();
    const master = must(masterOf(audio));
    expect(master.gain.events.at(-1)).toEqual({ kind: 'ramp', value: volumeGain(40), time: 3 });
    enter('drone-volume', '80', 'input');
    expect(master.gain.events.at(-1)?.value).toBeCloseTo(volumeGain(80), 9);
    audio.time = 10;
    action('toggle');
    expect(text('drone-status')).toBe('Pick a note and tap Play');
    expect(master.gain.events.at(-1)).toEqual({ kind: 'ramp', value: 0, time: 13 });
    expect(audio.oscillators[0]?.stoppedAt).toBe(13);
  });

  it('leaving the tab stops the drone at once', async () => {
    const audio = droneAudio();
    render({ audio });
    must(q('drone-toggle')).click();
    await settle();
    audio.stop('drone');
    flushSync();
    expect(text('drone-status')).toBe('Pick a note and tap Play');
    expect(audio.oscillators[0]?.stoppedAt).toBeLessThan(1.1);
  });

  it('says so when there is no audio', async () => {
    render();
    must(q('drone-toggle')).click();
    await settle();
    expect(text('drone-status')).toBe('No audio output is available on this device.');
  });
});

describe('Drone: mini click strip (T21)', () => {
  const strip = (asked: string[]) => (id: string) => {
    asked.push(id);
    return id === 'metronome'
      ? {
          component: TestMini,
          ctx: {
            toolId: 'metronome',
            hostId: 'drone',
            scope: { tool: 'metronome' },
            t: createTranslate(() => 'en', allTables),
            language: 'en',
            settings: undefined,
            audio: undefined,
          },
        }
      : undefined;
  };
  const mini = () => must(q('test-mini'));

  it("shows the Metronome's mini strip, told when the main Play plays", async () => {
    const asked: string[] = [];
    const audio = droneAudio();
    const { action } = render({ audio, mini: strip(asked) });
    expect(asked).toEqual(['metronome']);
    expect(mini().dataset.tool).toBe('metronome');
    expect(mini().dataset.hostPlaying).toBe('false');
    must(q('drone-toggle')).click();
    flushSync();
    expect(mini().dataset.hostPlaying).toBe('true');
    await settle();
    action('toggle');
    expect(mini().dataset.hostPlaying).toBe('false');
    action('toggle');
    expect(mini().dataset.hostPlaying).toBe('true');
    audio.stop('drone');
    flushSync();
    expect(mini().dataset.hostPlaying).toBe('false');
  });

  it('shows no strip when the shell gives none', () => {
    render();
    expect(q('test-mini')).toBeNull();
  });
});

describe('Drone message action (T44)', () => {
  it('drone.reference.hint links to Notes and tuning', () => {
    render();
    const link = q('drone-reference-action');
    expect(link?.tagName).toBe('A');
    expect(link?.getAttribute('href')).toBe('#/settings/music');
    expect(link?.getAttribute('aria-label')).toMatch(/^Notes and tuning/);
  });
});
