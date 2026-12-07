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

function render(opts: { audio?: FakeAudio; settings?: SettingsApi; language?: string } = {}) {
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
    mode: 'listen',
    setMode: () => undefined,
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
  return { settings, action: (id: string) => handler?.(id) };
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const text = (id: string) => q(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const listen = async () => {
  must(q('tuner-toggle')).click();
  await vi.waitFor(() => expect(text('tuner-note')).not.toBe('–'), { timeout: 2000 });
};
const at = (f: number, c: number) => () => tone(f * 2 ** (c / 1200), { harmonics: STRING });

describe('Tuner (Listen mode)', () => {
  it('shows note and needle as basics; cents, sensitivity and reference under More', () => {
    render({ audio: fakeAudio(at(440, 0)) });
    const more = must(q('more'));
    expect(q('tuner-note')).not.toBeNull();
    expect(q('tuner-needle')).not.toBeNull();
    expect(more.contains(q('tuner-note'))).toBe(false);
    expect(more.contains(q('tuner-needle'))).toBe(false);
    for (const id of ['tuner-cents', 'tuner-sensitivity', 'tuner-level', 'tuner-reference']) {
      expect(more.contains(q(id)), id).toBe(true);
    }
    expect(text('tuner-status')).toBe('Tap Listen and play a note');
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

  it('hides any feature through the cascade', async () => {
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
    const more = must(q('more'));
    expect(more.contains(q('tuner-tuning'))).toBe(false);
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
