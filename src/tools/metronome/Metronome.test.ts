import { afterEach, describe, expect, it, vi } from 'vitest';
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
import { createSettingsEngine } from '../../core/settings';
import Metronome from './Metronome.svelte';
import { metronomeTool } from './index';
import {
  accentsSetting,
  beatsSetting,
  countInSetting,
  silentSetting,
  soundSetting,
  subdivisionSetting,
  swingSetting,
  tempoSetting,
  unitSetting,
  vibrateSetting,
} from './settings';
import { CLICK_SOUNDS } from './player';
import { manualAudio, type ManualAudio } from './fakeAudio.test-helpers';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const scope = { tool: 'metronome' };

function render(
  opts: { audio?: ManualAudio; language?: string; mini?: (id: string) => MiniStrip | undefined } = {},
) {
  const settings = createSettingsEngine();
  const registry = createToolRegistry();
  registry.register(metronomeTool);
  registerAppSettings(settings, registry);
  let handler: ((id: string) => void) | undefined;
  const ctx: ToolContext = {
    toolId: 'metronome',
    scope,
    mode: undefined,
    setMode: () => undefined,
    features: createToolFeatures(settings, metronomeTool, scope),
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
  app = mount(Metronome, { target, props: { ctx } });
  flushSync();
  return { settings, action: (id: string) => (handler?.(id), flushSync()) };
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const must = <T,>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('missing element');
  return v;
};
const text = (id: string) => q(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const tempoInput = () => must(q('metronome-tempo')) as HTMLInputElement;
const beatButtons = () =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('[data-testid="metronome-beat"]'));
const choose = (id: string, value: string) => {
  const el = must(q(id)) as HTMLSelectElement;
  el.value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
};
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
  flushSync();
};

describe('Metronome', () => {
  it('keeps tempo, tap, meter and Start in view; the rest is in the Advanced settings panel', () => {
    render();
    const view = must(q('metronome'));
    const panel = must(q('advanced-panel'));
    for (const id of ['metronome-tempo', 'metronome-tap', 'metronome-beats', 'metronome-toggle']) {
      expect(view.contains(q(id)), id).toBe(true);
    }
    for (const id of [
      'metronome-accents',
      'metronome-subdivision',
      'metronome-swing',
      'metronome-silent',
      'metronome-vibrate',
      'metronome-count-in',
      'metronome-sound',
    ]) {
      expect(panel.contains(q(id)), id).toBe(true);
      expect(view.contains(q(id)), id).toBe(false);
    }
    // No shared "More" section.
    expect(q('more')).toBeNull();
    expect(tempoInput().value).toBe('120');
    expect(beatButtons().map((b) => b.dataset.accent)).toEqual(['loud', 'normal', 'normal', 'normal']);
    expect(text('metronome-status')).toBe('Tap Start');
  });

  it('starts and stops clicks; leaving the tab stops it', async () => {
    const audio = manualAudio();
    render({ audio });
    must(q('metronome-toggle')).click();
    await settle();
    expect(text('metronome-status')).toBe('Playing');
    audio.advance(1);
    expect(audio.clicks.length).toBeGreaterThan(1);
    audio.stop('metronome');
    flushSync();
    expect(text('metronome-status')).toBe('Tap Start');
    expect(audio.loops).toBe(0);
  });

  it('sets the tempo with buttons, input and hands-free actions, saved at the tool level', () => {
    const { settings, action } = render();
    must(q('metronome-tempo-up')).click();
    flushSync();
    expect(tempoInput().value).toBe('121');
    action('tempoDown');
    action('tempoDown');
    expect(tempoInput().value).toBe('119');
    tempoInput().value = '500';
    tempoInput().dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(tempoInput().value).toBe('300');
    expect(settings.get(tempoSetting, scope)).toBe(300);
  });

  it('tap tempo sets the tempo from the taps', () => {
    const { settings } = render();
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    for (let i = 0; i < 4; i++) {
      must(q('metronome-tap')).click();
      now += 750;
    }
    flushSync();
    expect(tempoInput().value).toBe('80');
    expect(settings.get(tempoSetting, scope)).toBe(80);
  });

  it('time signature: odd meters with one accent button per beat', () => {
    const { settings } = render();
    choose('metronome-beats', '7');
    choose('metronome-unit', '8');
    expect(beatButtons()).toHaveLength(7);
    expect(settings.get(beatsSetting, scope)).toBe(7);
    expect(settings.get(unitSetting, scope)).toBe(8);
  });

  it('tapping a beat cycles its accent loud → normal → soft → off', () => {
    const { settings } = render();
    const second = () => must(beatButtons()[1]);
    second().click();
    flushSync();
    expect(second().dataset.accent).toBe('soft');
    expect(second().getAttribute('aria-label')).toBe('Beat 2: Soft');
    second().click();
    flushSync();
    expect(second().dataset.accent).toBe('off');
    expect(settings.get(accentsSetting, scope)).toEqual(['loud', 'off', 'normal', 'normal']);
  });

  it('count-in plays first, then the status changes to playing', async () => {
    const audio = manualAudio();
    const { settings } = render({ audio });
    choose('metronome-count-in', '1');
    expect(settings.get(countInSetting, scope)).toBe(1);
    must(q('metronome-toggle')).click();
    await settle();
    expect(text('metronome-status')).toBe('Count-in…');
    audio.advance(1);
    flushSync();
    expect(text('metronome-status')).toBe('Count-in…');
    audio.advance(1.2); // 4 beats at 120 BPM = 2 s, then bar 0
    flushSync();
    expect(text('metronome-status')).toBe('Playing');
  });

  it('the toggle action starts it; without audio it says so', async () => {
    const { action } = render();
    action('toggle');
    await settle();
    expect(text('metronome-status')).toBe('No audio is available on this device.');
  });

  it('subdivisions and swing are saved and played; swing only for eighths and sixteenths', async () => {
    const audio = manualAudio();
    const { settings } = render({ audio });
    const swing = () => must(q('metronome-swing')) as HTMLInputElement;
    expect(swing().disabled).toBe(true);
    choose('metronome-subdivision', 'eighths');
    expect(settings.get(subdivisionSetting, scope)).toBe('eighths');
    expect(swing().disabled).toBe(false);
    swing().value = '75';
    swing().dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(settings.get(swingSetting, scope)).toBe(75);
    must(q('metronome-toggle')).click();
    await settle();
    audio.advance(1.05);
    // 120 BPM: beats 0.5 s apart, the swung eighth 75 % into each beat.
    const starts = audio.clicks.map((c) => c.startedAt ?? 0);
    [0.1, 0.475, 0.6, 0.975, 1.1].forEach((t, i) => expect(starts[i]).toBeCloseTo(t, 9));
    choose('metronome-subdivision', 'triplets');
    expect(swing().disabled).toBe(true);
  });

  it('the click sound choice is saved and used', async () => {
    const audio = manualAudio();
    const { settings } = render({ audio });
    choose('metronome-sound', 'wood');
    expect(settings.get(soundSetting, scope)).toBe('wood');
    must(q('metronome-toggle')).click();
    await settle();
    audio.advance(0.2);
    expect(audio.clicks[0]?.wave).toBe(CLICK_SOUNDS.wood.wave);
  });

  it('visual beat: the pulse and the beat button follow the clicks', async () => {
    const audio = manualAudio();
    render({ audio });
    const pulse = () => must(q('metronome-pulse'));
    expect(pulse().dataset.beat).toBe('');
    must(q('metronome-toggle')).click();
    await settle();
    audio.advance(0.15);
    flushSync();
    expect(pulse().dataset.beat).toBe('1');
    expect(pulse().classList.contains('loud')).toBe(true);
    expect(beatButtons()[0]?.dataset.now).toBe('true');
    audio.advance(0.5);
    flushSync();
    expect(pulse().dataset.beat).toBe('2');
    expect(pulse().classList.contains('loud')).toBe(false);
    expect(beatButtons()[1]?.dataset.now).toBe('true');
    expect(beatButtons()[0]?.dataset.now).toBeUndefined();
    must(q('metronome-toggle')).click();
    flushSync();
    expect(pulse().dataset.beat).toBe('');
  });

  it('silent mode: no sound, the visual beat and vibration keep time', async () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    try {
      const audio = manualAudio();
      const { settings } = render({ audio });
      expect(q('metronome-vibrate-missing')).toBeNull();
      must(q('metronome-silent')).click();
      must(q('metronome-vibrate')).click();
      flushSync();
      expect(settings.get(silentSetting, scope)).toBe(true);
      expect(settings.get(vibrateSetting, scope)).toBe(true);
      must(q('metronome-toggle')).click();
      await settle();
      audio.advance(1.15);
      flushSync();
      expect(audio.clicks).toEqual([]);
      expect(must(q('metronome-pulse')).dataset.beat).toBe('3');
      expect(vibrate.mock.calls).toEqual([[60], [30], [30]]);
    } finally {
      delete (navigator as { vibrate?: unknown }).vibrate;
    }
  });

  it('without the Vibration API the option is disabled and says so', () => {
    delete (navigator as { vibrate?: unknown }).vibrate;
    render();
    expect((must(q('metronome-vibrate')) as HTMLInputElement).disabled).toBe(true);
    expect(text('metronome-vibrate-missing')).toBe('This device or browser cannot vibrate.');
  });
});

describe('Metronome: mini drone strip (T21)', () => {
  const strip = (asked: string[]) => (id: string) => {
    asked.push(id);
    return id === 'drone'
      ? {
          component: TestMini,
          ctx: {
            toolId: 'drone',
            hostId: 'metronome',
            scope: { tool: 'drone' },
            t: createTranslate(() => 'en', allTables),
            language: 'en',
            settings: undefined,
            audio: undefined,
          },
        }
      : undefined;
  };
  const mini = () => must(q('test-mini'));

  it("shows the Drone's mini strip, told when the main Start runs (count-in included)", async () => {
    const asked: string[] = [];
    const audio = manualAudio();
    const { settings, action } = render({ audio, mini: strip(asked) });
    expect(asked).toEqual(['drone']);
    // The strip lives in the panel, mounted even while the panel is closed.
    expect(must(q('advanced-panel')).contains(mini())).toBe(true);
    expect(mini().dataset.tool).toBe('drone');
    expect(mini().dataset.hostPlaying).toBe('false');
    await settings.set(countInSetting, 'tool', 1, scope);
    must(q('metronome-toggle')).click();
    flushSync();
    expect(text('metronome-status')).toBe('Count-in…');
    expect(mini().dataset.hostPlaying).toBe('true');
    await settle();
    action('toggle');
    expect(mini().dataset.hostPlaying).toBe('false');
  });

  it('shows no strip when the shell gives none', () => {
    render();
    expect(q('test-mini')).toBeNull();
    // The Advanced settings button is there without the strip too (D27).
    expect(q('advanced-open')).not.toBeNull();
  });
});
