import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { registerAppSettings } from '../../appSettings';
import { createToolRegistry, createToolFeatures, featureSettingId, type ToolContext } from '../../core/tools';
import { allTables, createTranslate } from '../../core/i18n';
import { a4Setting, transpositionSetting } from '../../core/music';
import { createSettingsEngine, type SettingsApi } from '../../core/settings';
import Tuner from './Tuner.svelte';
import { tunerTool } from './index';
import { sensitivitySetting, tuningSetting } from './settings';
import { fakeAudio, type FakeAudio } from './fakeAudio.test-helpers';
import { STRING, must, tone } from './signals.test-helpers';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

const scope = { tool: 'tuner' };

function render(
  opts: { audio?: FakeAudio; settings?: SettingsApi; language?: string; mode?: string } = {},
) {
  const modes: string[] = [];
  const settings =
    opts.settings ??
    (() => {
      const s = createSettingsEngine();
      const registry = createToolRegistry();
      registry.register(tunerTool);
      registerAppSettings(s, registry);
      return s;
    })();
  let handler: ((id: string) => void) | undefined;
  const ctx: ToolContext = {
    toolId: 'tuner',
    scope,
    mode: opts.mode ?? 'listen',
    setMode: (id) => void modes.push(id),
    features: createToolFeatures(settings, tunerTool, scope),
    onAction: (h) => {
      handler = h;
      return () => (handler = undefined);
    },
    t: createTranslate(() => opts.language ?? 'en', allTables),
    language: opts.language ?? 'en',
    settings,
    audio: opts.audio,
  };
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(Tuner, { target, props: { ctx } });
  flushSync();
  return { settings, modes, action: (id: string) => handler?.(id) };
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const text = (id: string) => q(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const listen = async () => {
  must(q('tuner-toggle')).click();
  await vi.waitFor(() => expect(text('tuner-note')).not.toBe('–'), { timeout: 2000 });
};
const at = (f: number, c: number) => () => tone(f * 2 ** (c / 1200), { harmonics: STRING });

describe('Tuner (Listen mode)', () => {
  it('shows note, needle and cents in view; sensitivity and A4 in the Advanced settings panel', () => {
    render({ audio: fakeAudio(at(440, 0)) });
    const view = must(q('tuner'));
    const panel = must(q('advanced-panel'));
    for (const id of ['tuner-note', 'tuner-needle', 'tuner-cents', 'tuner-tuning', 'tuner-toggle']) {
      expect(view.contains(q(id)), id).toBe(true);
    }
    for (const id of ['tuner-sensitivity', 'tuner-level', 'tuner-a4', 'tuner-reference']) {
      expect(panel.contains(q(id)), id).toBe(true);
      expect(view.contains(q(id)), id).toBe(false);
    }
    expect(q('more')).toBeNull();
    expect(text('tuner-status')).toBe('Tap Listen and play a note');
  });

  it('gives the note display a role, so its label is read out (T25 accessibility pass)', () => {
    render({ audio: fakeAudio(at(440, 0)) });
    const note = must(q('tuner-note'));
    // aria-label is not allowed on a plain <p> (no role): screen readers would drop it.
    expect(note.getAttribute('role')).toBe('group');
    expect(note.getAttribute('aria-label')).toBeTruthy();
  });

  it('listens to the microphone and shows note name, needle and cents', async () => {
    render({ audio: fakeAudio(at(440, 12)) });
    await listen();
    expect(text('tuner-note')).toBe('A4');
    expect(text('tuner-cents')).toMatch(/^\+12 cents · 44\d\.\d Hz$/);
    expect(Number(must(q('tuner-needle')).dataset.angle)).toBeCloseTo(12 * 1.2, 0);
    expect(text('tuner-status')).toBe('Too high (sharp)');
    expect(must(q('tuner-toggle')).getAttribute('aria-pressed')).toBe('true');
  });

  it('says in tune within the tolerance, flat below', async () => {
    render({ audio: fakeAudio(at(196, -2)) });
    await listen();
    expect(text('tuner-note')).toBe('G3');
    expect(text('tuner-status')).toBe('In tune');
    unmount(must(app));
    app = undefined;
    render({ audio: fakeAudio(at(196, -30)) });
    await listen();
    expect(text('tuner-status')).toBe('Too low (flat)');
  });

  it('takes A4 and transposition from the cascade, and follows changes live', async () => {
    const { settings } = render({ audio: fakeAudio(at(440, 0)) });
    await settings.set(a4Setting, 'app', 442);
    await listen();
    expect(text('tuner-cents')).toMatch(/^−8 cents/);
    expect(text('tuner-reference')).toContain('A4 = 442 Hz');
    await settings.set(transpositionSetting, 'tool', 'Bb', scope);
    await vi.waitFor(() => expect(text('tuner-note')).toBe('B4'));
    expect(text('tuner-reference')).toContain('B♭ instrument');
  });

  it('names notes in the UI language', async () => {
    render({ audio: fakeAudio(at(293.66, 0)), language: 'fr' });
    await listen();
    expect(text('tuner-note')).toBe('Ré4');
  });

  it('the A4 control writes the tool value of core.music.a4 and applies at once', async () => {
    const { settings } = render({ audio: fakeAudio(at(440, 0)) });
    await listen();
    const select = must(q('tuner-a4')) as HTMLSelectElement;
    expect(select.value).toBe('440');
    expect([select.options[0]?.value, select.options[select.options.length - 1]?.value]).toEqual([
      '415',
      '466',
    ]);
    select.value = '442';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(settings.get(a4Setting, scope)).toBe(442);
    expect(settings.source(a4Setting, scope)).toBe('tool');
    await vi.waitFor(() => expect(text('tuner-cents')).toMatch(/^−8 cents/));
  });

  it('the sensitivity control writes the tool value of the cascade and gates quiet input', async () => {
    const quiet = () => tone(440, { amplitude: 0.003 }); // about −53 dBFS
    const { settings } = render({ audio: fakeAudio(quiet) });
    const slider = q('tuner-sensitivity') as HTMLInputElement;
    slider.value = '10'; // threshold −26 dBFS: the quiet tone is ignored
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    expect(settings.get(sensitivitySetting, scope)).toBe(10);
    expect(settings.source(sensitivitySetting, scope)).toBe('tool');
    must(q('tuner-toggle')).click();
    await new Promise((r) => setTimeout(r, 100));
    expect(text('tuner-note')).toBe('–');
    slider.value = '90'; // threshold −74 dBFS
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(text('tuner-note')).toBe('A4'));
  });

  it('always offers the Advanced settings button, in both modes, whatever is hidden (D27)', async () => {
    for (const mode of ['listen', 'play']) {
      const { settings } = render({ mode });
      for (const feature of tunerTool.features) {
        await settings.set(featureSettingId('tuner', feature.id), 'app', false);
      }
      flushSync();
      expect(q('advanced-open'), mode).not.toBeNull();
      expect(q('tuner-a4'), mode).not.toBeNull();
      expect(q('tuner-sensitivity') !== null, mode).toBe(mode === 'listen');
      unmount(must(app));
      app = undefined;
      document.body.innerHTML = '';
    }
  });

  it('hides a main-screen feature through the cascade', async () => {
    const { settings } = render({ audio: fakeAudio(at(440, 0)) });
    await settings.set(featureSettingId('tuner', 'needle'), 'app', false);
    flushSync();
    expect(q('tuner-needle')).toBeNull();
    expect(q('tuner-note')).not.toBeNull();
  });

  it('stops and releases the mic on the toggle action, on audio.stop (leaving the tab) and on Stop', async () => {
    const audio = fakeAudio(at(440, 0));
    const { action } = render({ audio });
    action('toggle');
    await vi.waitFor(() => expect(text('tuner-note')).toBe('A4'));
    audio.stop('tuner');
    flushSync();
    expect(text('tuner-note')).toBe('–');
    expect(audio.micReleases).toBe(1);
    await listen();
    must(q('tuner-toggle')).click();
    flushSync();
    expect(text('tuner-status')).toBe('Tap Listen and play a note');
    expect(audio.micReleases).toBe(2);
  });

  it('explains a refused or missing microphone', async () => {
    render({ audio: fakeAudio(at(440, 0), 'denied') });
    must(q('tuner-toggle')).click();
    await vi.waitFor(() => expect(text('tuner-status')).toContain('refused'));
    unmount(must(app));
    app = undefined;
    render({});
    must(q('tuner-toggle')).click();
    await vi.waitFor(() => expect(text('tuner-status')).toContain('No microphone'));
  });
});

describe('Tuner (string presets)', () => {
  const strings = () =>
    [...document.querySelectorAll<HTMLElement>('[data-testid="tuner-string"]')].map((li) => ({
      name: li.textContent?.trim(),
      current: li.getAttribute('aria-current') === 'true',
    }));

  it('is chromatic by default; the picker writes the tool value and shows the target strings', () => {
    const { settings } = render({ audio: fakeAudio(at(440, 0)) });
    expect(must(q('tuner')).contains(q('tuner-tuning'))).toBe(true);
    expect(q('tuner-strings')).toBeNull();
    const select = must(q('tuner-tuning')) as HTMLSelectElement;
    expect(select.value).toBe('chromatic');
    select.value = 'guitar.standard';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(settings.get(tuningSetting, scope)).toBe('guitar.standard');
    expect(settings.source(tuningSetting, scope)).toBe('tool');
    expect(strings().map((s) => s.name)).toEqual(['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
    expect(strings().some((s) => s.current)).toBe(false);
    expect(text('tuner-detected')).toBe('Play a string');
  });

  it('marks the detected string and measures the needle from it', async () => {
    const { settings } = render({ audio: fakeAudio(at(146.83, -20)) });
    await settings.set(tuningSetting, 'tool', 'guitar.dropD', scope);
    await listen();
    expect(strings().find((s) => s.current)?.name).toBe('D3');
    expect(strings().filter((s) => s.current)).toHaveLength(1);
    expect(text('tuner-detected')).toBe('Nearest string: D3');
    expect(Number(must(q('tuner-needle')).dataset.angle)).toBeCloseTo(-20 * 1.2, 0);
    expect(text('tuner-status')).toBe('Too low (flat)');
  });

  it('shows how far off a string tuned a tone away is (beyond the nearest note)', async () => {
    // F♯2 played on the low E string: 200 cents sharp of E2; chromatic would call it in tune.
    const { settings } = render({ audio: fakeAudio(at(92.5, 0)) });
    await settings.set(tuningSetting, 'app', 'guitar.standard');
    await listen();
    expect(strings().find((s) => s.current)?.name).toBe('E2');
    expect(text('tuner-status')).toBe('Too high (sharp)');
    expect(Number(must(q('tuner-needle')).dataset.angle)).toBeCloseTo(60, 0);
    expect(text('tuner-cents')).toMatch(/^\+200 cents/);
  });

  it('names target strings in the UI language and follows the transposition', async () => {
    const { settings } = render({ audio: fakeAudio(at(440, 0)), language: 'fr' });
    await settings.set(tuningSetting, 'tool', 'violin', scope);
    flushSync();
    expect(strings().map((s) => s.name)).toEqual(['Sol3', 'Ré4', 'La4', 'Mi5']);
    await settings.set(transpositionSetting, 'tool', 'Bb', scope);
    flushSync();
    expect(strings().map((s) => s.name)).toEqual(['La3', 'Mi4', 'Si4', 'Fa♯5']);
  });

  it('hides the string presets through the cascade', async () => {
    const { settings } = render({ audio: fakeAudio(at(440, 0)) });
    await settings.set(tuningSetting, 'tool', 'cello', scope);
    await settings.set(featureSettingId('tuner', 'strings'), 'app', false);
    flushSync();
    expect(q('tuner-tuning')).toBeNull();
    expect(q('tuner-strings')).toBeNull();
  });
});

describe('Tuner (Play mode)', () => {
  const select = (id: string, value: string) => {
    const el = must(q(id)) as HTMLSelectElement;
    el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
  };
  const toPlay = () => {
    must(q('tuner-mode-play')).click();
    flushSync();
  };

  it('declares Listen and Play modes, Listen first', () => {
    expect(tunerTool.modes?.map((m) => m.id)).toEqual(['listen', 'play']);
  });

  it('switches to Play and reports the mode; Listen controls are gone', () => {
    const { modes } = render({ audio: fakeAudio(at(440, 0)) });
    expect(q('tuner-mode-listen')?.getAttribute('aria-pressed')).toBe('true');
    expect(q('tuner-play')).toBeNull();
    toPlay();
    expect(modes).toEqual(['play']);
    expect(q('tuner-mode-play')?.getAttribute('aria-pressed')).toBe('true');
    expect(q('tuner-play')).not.toBeNull();
    for (const id of ['tuner-toggle', 'tuner-note', 'tuner-needle', 'tuner-strings', 'tuner-cents']) {
      expect(q(id), id).toBeNull();
    }
    expect(text('tuner-status')).toBe('Pick a note and tap Play');
  });

  it('opens in Play when that is the current mode', () => {
    render({ audio: fakeAudio(at(440, 0)), mode: 'play' });
    expect(q('tuner-play')).not.toBeNull();
  });

  it('picks note and octave and plays the target note, without the microphone', async () => {
    const audio = fakeAudio(at(440, 0));
    render({ audio, mode: 'play' });
    expect(text('tuner-play-frequency')).toBe('A4 · 440.0 Hz');
    select('tuner-play-note', '4'); // E
    select('tuner-play-octave', '2');
    expect(text('tuner-play-frequency')).toBe('E2 · 82.4 Hz');
    must(q('tuner-play-toggle')).click();
    await vi.waitFor(() => expect(audio.oscillators).toHaveLength(1));
    expect(audio.oscillators[0]?.frequency).toBeCloseTo(82.407, 2);
    expect(text('tuner-status')).toBe('Playing E2');
    expect(q('tuner-play-toggle')?.getAttribute('aria-pressed')).toBe('true');
    expect(audio.micRequests).toBe(0);
    // Changing the note while playing changes the sounding pitch.
    select('tuner-play-octave', '3');
    expect(audio.oscillators[0]?.frequency).toBeCloseTo(164.814, 2);
    must(q('tuner-play-toggle')).click();
    flushSync();
    expect(audio.oscillators[0]?.stoppedAt).not.toBeNull();
    expect(text('tuner-status')).toBe('Pick a note and tap Play');
  });

  it('follows A4 and transposition from the cascade', async () => {
    const { settings } = render({ audio: fakeAudio(at(440, 0)), mode: 'play' });
    await settings.set(a4Setting, 'app', 442);
    await settings.set(transpositionSetting, 'app', 'Bb');
    flushSync();
    // Written A4 for a B♭ instrument sounds concert G4 at A4 = 442.
    expect(text('tuner-play-frequency')).toBe('A4 · 393.8 Hz');
  });

  it('names the notes in the UI language', () => {
    render({ audio: fakeAudio(at(440, 0)), mode: 'play', language: 'fr' });
    expect(text('tuner-play-frequency')).toBe('La4 · 440.0 Hz');
    const options = [...must(q('tuner-play-note')).querySelectorAll('option')];
    expect(options.map((o) => o.textContent?.trim())[0]).toBe('Do');
  });

  it('never measures and plays at once: switching mode stops the other', async () => {
    const audio = fakeAudio(at(440, 0));
    render({ audio });
    await listen();
    expect(audio.micRequests).toBe(1);
    toPlay();
    expect(audio.micReleases).toBe(1);
    must(q('tuner-play-toggle')).click();
    await vi.waitFor(() => expect(audio.oscillators).toHaveLength(1));
    must(q('tuner-mode-listen')).click();
    flushSync();
    expect(audio.oscillators[0]?.stoppedAt).not.toBeNull();
    expect(q('tuner-play')).toBeNull();
    expect(text('tuner-status')).toBe('Tap Listen and play a note');
  });

  it('the toggle action plays and stops in Play; audio.stop (leaving the tab) silences it', async () => {
    const audio = fakeAudio(at(440, 0));
    const { action } = render({ audio, mode: 'play' });
    action('toggle');
    await vi.waitFor(() => expect(audio.oscillators).toHaveLength(1));
    action('toggle');
    flushSync();
    expect(audio.oscillators[0]?.stoppedAt).not.toBeNull();
    action('toggle');
    await vi.waitFor(() => expect(audio.oscillators).toHaveLength(2));
    audio.stop('tuner');
    flushSync();
    expect(audio.oscillators[1]?.stoppedAt).not.toBeNull();
    expect(audio.micRequests).toBe(0);
  });

  it('explains when no audio is available', async () => {
    render({ mode: 'play' });
    must(q('tuner-play-toggle')).click();
    flushSync();
    expect(text('tuner-status')).toBe('No audio output is available on this device.');
  });
});

describe('Tuner message actions (T44)', () => {
  it('tuner.advanced.hint links to the Tuner drawer at its own transposition row', () => {
    render({ audio: fakeAudio(at(440, 0)) });
    const link = q('tuner-advanced-action');
    expect(link?.getAttribute('href')).toBe('#/settings/tuner/core.music.transposition');
    expect(link?.dataset.messageAction).toBe('transposition');
  });

  it('tuner.error.denied has a help sentence and no settings action', async () => {
    render({ audio: fakeAudio(at(440, 0), 'denied') });
    must(q('tuner-toggle')).click();
    await vi.waitFor(() => expect(text('tuner-status')).toMatch(/refused/), { timeout: 2000 });
    expect(text('tuner-status')).toBe(
      'Microphone access was refused. Allow it in the browser to use the tuner.',
    );
    expect(q('tuner-status')?.querySelector('a, button')).toBeNull();
    expect(q('tuner-status')?.nextElementSibling?.getAttribute('data-message-action')).toBeNull();
  });
});
