import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { registerAppSettings } from '../../../appSettings';
import { createToolRegistry, type MiniContext } from '../../../core/tools';
import { allTables, createTranslate } from '../../../core/i18n';
import { createSettingsEngine } from '../../../core/settings';
import { metronomeTool } from '../index';
import { beatsSetting, tempoSetting, unitSetting } from '../settings';
import { manualAudio, type ManualAudio } from '../fakeAudio.test-helpers';
import MiniClick from './MiniClick.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

const scope = { preset: 'p1', tool: 'metronome' };

function render(audio?: ManualAudio) {
  const settings = createSettingsEngine();
  const registry = createToolRegistry();
  registry.register(metronomeTool);
  registerAppSettings(settings, registry);
  const ctx: MiniContext = {
    toolId: 'metronome',
    hostId: 'drone',
    scope,
    t: createTranslate(() => 'en', allTables),
    language: 'en',
    settings,
    audio,
  };
  const props = $state({ ctx, hostPlaying: false });
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(MiniClick, { target, props });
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
const press = (id: string) => {
  must(q(id)).click();
  flushSync();
};
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
  flushSync();
};
const started = (audio: ManualAudio) => audio.clicks.filter((c) => c.startedAt !== null).length;

describe('MiniClick', () => {
  it('shows tempo, meter and an on/off switch that starts off', () => {
    render();
    expect((must(q('mini-click-tempo')) as HTMLInputElement).value).toBe('120');
    expect((must(q('mini-click-beats')) as HTMLSelectElement).value).toBe('4');
    expect((must(q('mini-click-unit')) as HTMLSelectElement).value).toBe('4');
    expect(q('mini-click-toggle')?.getAttribute('aria-pressed')).toBe('false');
    expect(q('mini-click-toggle')?.textContent).toContain('Off');
  });

  it('stays silent while off, even when the host plays', async () => {
    const audio = manualAudio();
    const { host } = render(audio);
    host(true);
    await settle();
    audio.advance(1);
    expect(audio.clicks).toHaveLength(0);
  });

  it('when on, clicks while the host plays and stops with it', async () => {
    const audio = manualAudio();
    const { host } = render(audio);
    press('mini-click-toggle');
    expect(q('mini-click-toggle')?.getAttribute('aria-pressed')).toBe('true');
    expect(audio.loops).toBe(0);
    host(true);
    await settle();
    audio.advance(1);
    expect(started(audio)).toBeGreaterThan(1);
    host(false);
    const before = audio.clicks.length;
    audio.advance(1);
    expect(audio.clicks).toHaveLength(before);
  });

  it('switching on while the host plays starts at once; off stops', async () => {
    const audio = manualAudio();
    const { host } = render(audio);
    host(true);
    press('mini-click-toggle');
    await settle();
    audio.advance(1);
    expect(started(audio)).toBeGreaterThan(1);
    press('mini-click-toggle');
    const before = audio.clicks.length;
    audio.advance(1);
    expect(audio.clicks).toHaveLength(before);
  });

  it("leaving the host tab stops the click (audio.onStop on the host's id)", async () => {
    const audio = manualAudio();
    const { host } = render(audio);
    press('mini-click-toggle');
    host(true);
    await settle();
    audio.advance(1);
    expect(started(audio)).toBeGreaterThan(1);
    audio.stop('drone');
    const before = audio.clicks.length;
    audio.advance(1);
    expect(audio.clicks).toHaveLength(before);
  });

  it("tempo and meter are the Metronome's settings, saved at its tool level", async () => {
    const audio = manualAudio();
    const { settings, host } = render(audio);
    press('mini-click-tempo-up');
    expect(settings.get(tempoSetting, scope)).toBe(121);
    const tempo = must(q('mini-click-tempo')) as HTMLInputElement;
    tempo.value = '60';
    tempo.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(settings.get(tempoSetting, scope)).toBe(60);
    const beats = must(q('mini-click-beats')) as HTMLSelectElement;
    beats.value = '3';
    beats.dispatchEvent(new Event('change', { bubbles: true }));
    const unit = must(q('mini-click-unit')) as HTMLSelectElement;
    unit.value = '8';
    unit.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(settings.get(beatsSetting, scope)).toBe(3);
    expect(settings.get(unitSetting, scope)).toBe(8);
    // Values set elsewhere (the Metronome tab) show here.
    await settings.set(tempoSetting, 'tool', 90, scope);
    flushSync();
    expect(tempo.value).toBe('90');

    // The click plays at the current tempo (90 BPM).
    press('mini-click-toggle');
    host(true);
    await settle();
    audio.advance(2.05);
    const beatsHeard = audio.clicks.filter((c) => c.startedAt !== null).map((c) => c.startedAt);
    expect(beatsHeard.length).toBeGreaterThanOrEqual(3);
    const gap = (beatsHeard[1] ?? 0) - (beatsHeard[0] ?? 0);
    expect(gap).toBeCloseTo(60 / 90, 5);
  });
});
