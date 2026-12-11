import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { createSettingsEngine } from '../../core/settings';
import {
  handsFreeSettings,
  keyboardEnabled,
  pedalEnabled,
  pedalKeys,
  tapZoneEnabled,
} from '../../core/handsfree';
import { wakeLockTimeoutMinutes } from '../../core/wakelock';
import { allTables, createTranslate } from '../../core/i18n';
import { toolMode } from '../../core/presets';
import type { ToolDefinition } from '../../core/tools';
import Shell from '../shell/Shell.svelte';
import Probe from './ActionTool.svelte';

const fake = (id: string, withActions = true): ToolDefinition => ({
  id,
  nameKey: `${id}.name`,
  icon: Probe as never,
  features: [],
  settings: [],
  ...(withActions
    ? {
        actions: [
          { id: 'toggle', labelKey: 'fake.toggle', defaultKeys: [' '] },
          { id: 'tempoUp', labelKey: 'fake.up', defaultKeys: ['ArrowUp'] },
        ],
      }
    : {}),
  component: Probe as never,
});
const tools = [fake('metronome'), fake('drone'), fake('tuner', false)];

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

function render() {
  const settings = createSettingsEngine();
  settings.register(toolMode);
  settings.register(wakeLockTimeoutMinutes);
  for (const d of handsFreeSettings) settings.register(d);
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(Shell, {
    target,
    props: {
      tools,
      presets: [{ id: 'p1', name: 'Guitar', toolIds: ['drone', 'metronome'] }],
      languages: ['en'],
      language: 'en',
      t: createTranslate(() => 'en', allTables),
      onLanguage: () => undefined,
      settings,
    },
  });
  flushSync();
  const q = (sel: string) => target.querySelector<HTMLElement>(sel);
  q('[data-testid="launch-all"]')?.click();
  flushSync();
  return { settings, q, target };
}
const press = (key: string, init: KeyboardEventInit = {}, el: EventTarget = document.body) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(e);
  flushSync();
  return e;
};

/** Hands-free is an item of the top-bar menu, offered with a fine pointer (T32). */
function openHandsFree(q: (sel: string) => HTMLElement | null) {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  q('[data-testid="open-menu"]')?.click();
  flushSync();
  q('[data-testid="open-handsfree"]')?.click();
  flushSync();
  vi.unstubAllGlobals();
}

describe('hands-free in the shell', () => {
  it('leaves keys alone inside the open top-bar menu', () => {
    const { q } = render();
    q('[data-testid="open-menu"]')?.click();
    flushSync();
    const e = press(' ', {}, q('[data-testid="open-settings"]') as HTMLElement);
    expect(e.defaultPrevented).toBe(false);
    expect(q('[data-testid="last-action"]')?.textContent).toBe('');
  });

  it('keyboard shortcuts trigger the shown tool actions', () => {
    const { q } = render();
    const e = press(' ');
    expect(q('[data-testid="last-action"]')?.textContent).toBe('toggle');
    expect(e.defaultPrevented).toBe(true);
    press('ArrowUp');
    expect(q('[data-testid="last-action"]')?.textContent).toBe('tempoUp');
    press('x');
    expect(q('[data-testid="last-action"]')?.textContent).toBe('tempoUp');
  });

  it('ignores typing targets, modifier combos, repeats and dialogs', () => {
    const { q } = render();
    const input = document.createElement('input');
    document.body.append(input);
    press(' ', {}, input);
    press(' ', { ctrlKey: true });
    press(' ', { repeat: true });
    expect(q('[data-testid="last-action"]')?.textContent).toBe('');
    openHandsFree(q);
    press(' ');
    expect(q('[data-testid="last-action"]')?.textContent).toBe('');
  });

  it('does nothing for a tool without actions', () => {
    const { q } = render();
    q('[data-tool-id="tuner"]')?.click();
    flushSync();
    expect(press(' ').defaultPrevented).toBe(false);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    q('[data-testid="open-menu"]')?.click();
    flushSync();
    expect(q('[data-testid="open-handsfree"]')).not.toBeNull();
    vi.unstubAllGlobals();
  });

  it('keyboard availability follows the cascade (tool level wins over app)', async () => {
    const { q, settings } = render();
    await settings.set(keyboardEnabled, 'app', false);
    press(' ');
    expect(q('[data-testid="last-action"]')?.textContent).toBe('');
    await settings.set(keyboardEnabled, 'tool', true, { tool: 'metronome' });
    press(' ');
    expect(q('[data-testid="last-action"]')?.textContent).toBe('toggle');
  });

  it('pedal keys come from the per-tool mapping and can be turned off', async () => {
    const { q, settings } = render();
    await settings.set(pedalKeys, 'tool', { toggle: ['PageDown'] }, { tool: 'metronome' });
    press('PageDown');
    expect(q('[data-testid="last-action"]')?.textContent).toBe('toggle');
    await settings.set(pedalEnabled, 'app', false);
    press('ArrowUp'); // keyboard still on
    expect(q('[data-testid="last-action"]')?.textContent).toBe('tempoUp');
    press('PageDown');
    expect(q('[data-testid="last-action"]')?.textContent).toBe('tempoUp');
  });

  it('the big tap zone shows only when enabled and triggers the toggle action', async () => {
    const { q, settings } = render();
    expect(q('[data-testid="tap-zone"]')).toBeNull();
    await settings.set(tapZoneEnabled, 'app', true);
    flushSync();
    q('[data-testid="tap-zone"]')?.click();
    flushSync();
    expect(q('[data-testid="last-action"]')?.textContent).toBe('toggle');
    await settings.set(tapZoneEnabled, 'tool', false, { tool: 'metronome' });
    flushSync();
    expect(q('[data-testid="tap-zone"]')).toBeNull();
  });
});

describe('hands-free help', () => {
  it('lists keyboard shortcuts of the tool and the wake lock rule', () => {
    const { q } = render();
    openHandsFree(q);
    expect(q('[data-testid="shortcut-toggle"]')?.textContent).toContain('Space');
    expect(q('[data-testid="shortcut-tempoUp"]')?.textContent).toContain('ArrowUp');
    expect(q('[data-testid="handsfree-wakelock"]')?.textContent).toContain('10 minutes');
    expect(q('[data-testid="handsfree-wakelock"]')?.textContent).toContain('cannot be turned off');
  });

  it('learns a pedal key per tool and clears it', async () => {
    const { q, settings } = render();
    openHandsFree(q);
    expect(q('[data-testid="pedal-key-toggle"]')?.textContent).toContain('Not set');
    q('[data-testid="pedal-learn-toggle"]')?.click();
    flushSync();
    expect(q('[data-testid="pedal-key-toggle"]')?.textContent).toContain('Press a key');
    press('PageDown', {}, q('[data-testid="handsfree-help"]') as HTMLElement);
    await Promise.resolve();
    flushSync();
    expect(settings.get(pedalKeys, { tool: 'metronome' })).toEqual({ toggle: ['PageDown'] });
    expect(settings.get(pedalKeys, { tool: 'drone' })).toEqual({});
    expect(q('[data-testid="pedal-key-toggle"]')?.textContent).toContain('PageDown');
    // Learning the same key for another action moves it.
    q('[data-testid="pedal-learn-tempoUp"]')?.click();
    flushSync();
    press('PageDown', {}, q('[data-testid="handsfree-help"]') as HTMLElement);
    flushSync();
    expect(settings.get(pedalKeys, { tool: 'metronome' })).toEqual({ tempoUp: ['PageDown'] });
    q('[data-testid="pedal-clear-tempoUp"]')?.click();
    flushSync();
    expect(settings.get(pedalKeys, { tool: 'metronome' })).toEqual({});
  });

  it('Escape while learning cancels without closing', () => {
    const { q } = render();
    openHandsFree(q);
    q('[data-testid="pedal-learn-toggle"]')?.click();
    flushSync();
    press('Escape', {}, q('[data-testid="handsfree-help"]') as HTMLElement);
    expect(q('[data-testid="handsfree-help"]')).not.toBeNull();
    expect(q('[data-testid="pedal-key-toggle"]')?.textContent).toContain('Not set');
  });
});
