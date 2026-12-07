import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { registerAppSettings } from '../../appSettings';
import { createToolFeatures, createToolRegistry, type ToolContext } from '../../core/tools';
import { allTables, createTranslate } from '../../core/i18n';
import { createSettingsEngine } from '../../core/settings';
import Metronome from './Metronome.svelte';
import { metronomeTool } from './index';
import { accentsSetting, beatsSetting, countInSetting, tempoSetting, unitSetting } from './settings';
import { manualAudio, type ManualAudio } from './fakeAudio.test-helpers';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const scope = { tool: 'metronome' };

function render(opts: { audio?: ManualAudio; language?: string } = {}) {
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
  it('shows tempo, tap, meter and accents as basics; count-in under More', () => {
    render();
    const more = must(q('more'));
    for (const id of ['metronome-tempo', 'metronome-tap', 'metronome-beats', 'metronome-accents']) {
      expect(q(id), id).not.toBeNull();
      expect(more.contains(q(id)), id).toBe(false);
    }
    expect(more.contains(q('metronome-count-in'))).toBe(true);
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
});
