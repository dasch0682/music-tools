import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import { createSettingsHistory } from '../../core/history';
import { createPresets, toolMode } from '../../core/presets';
import { createStubStorage } from '../../core/storage';
import { encodePayload } from '../../core/sharing';
import { createSettingsEngine } from '../../core/settings';
import type { ToolDefinition } from '../../core/tools';
import Shell from './Shell.svelte';
import Probe from './TestTool.svelte';
import MiniHost from './TestMiniHost.svelte';
import HandoffProbe from './TestHandoff.svelte';
import TestMini from '../../core/tools/TestMini.svelte';
import BlockedTool from '../cleanup/BlockedTool.svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { defaultPreset } from './settings';
import type { PresetSummary } from './types';

const tool = (id: string): ToolDefinition => ({
  id,
  nameKey: `${id}.name`,
  icon: Probe as never,
  features: [{ id: 'main', labelKey: `${id}.main`, level: 'basic' }],
  settings: [],
  component: Probe as never,
});
const tools = ['tuner', 'metronome', 'drone'].map((id) =>
  id === 'tuner'
    ? {
        ...tool(id),
        modes: [
          { id: 'a', labelKey: 'tuner.a' },
          { id: 'b', labelKey: 'tuner.b' },
        ],
      }
    : tool(id),
);
const presets: PresetSummary[] = [{ id: 'p1', name: 'Guitar', toolIds: ['drone', 'tuner'] }];

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  window.history.replaceState(null, '', window.location.pathname);
});

function render(extra: Record<string, unknown> = {}) {
  let language = 'en';
  const target = document.createElement('div');
  document.body.append(target);
  const onLanguage = vi.fn((l: string) => (language = l));
  app = mount(Shell, {
    target,
    props: {
      tools,
      presets,
      languages: ['en', 'es', 'fr'],
      language: 'en',
      t: createTranslate(() => language, allTables),
      onLanguage,
      ...extra,
    },
  });
  flushSync();
  return { target, onLanguage };
}
const q = (el: Element, sel: string) => el.querySelector<HTMLElement>(sel);
const click = (el: HTMLElement | null) => {
  el?.click();
  flushSync();
};
/** Clicks a top-bar menu item, opening the menu first (T32). */
const menu = (target: Element, id: string) => {
  click(q(target, '[data-testid="open-menu"]'));
  click(q(target, `[data-testid="${id}"]`));
};
const inMenu = (target: Element, id: string) => {
  click(q(target, '[data-testid="open-menu"]'));
  const found = q(target, `[data-testid="${id}"]`);
  click(q(target, '[data-testid="open-menu"]'));
  return found;
};

describe('Shell feedback (T30)', () => {
  it('is reachable from the launch screen, and from the settings menu', () => {
    const settings = createSettingsEngine();
    const { target } = render({ settings });
    expect(q(document.body, '[data-testid="feedback-dialog"]')).toBeNull();
    menu(target, 'open-feedback');
    expect(q(document.body, '[data-testid="feedback-dialog"]')).not.toBeNull();
    expect(q(document.body, '[data-testid="feedback-preview"]')?.textContent).toContain(
      'Screen: launch screen',
    );
    click(q(document.body, '[data-testid="feedback-close"]'));
    expect(q(document.body, '[data-testid="feedback-dialog"]')).toBeNull();
    menu(target, 'open-settings');
    click(q(document.body, '[data-drawer="help"]'));
    click(q(document.body, '[data-testid="settings-feedback"]'));
    expect(q(document.body, '[data-testid="feedback-dialog"]')).not.toBeNull();
  });

  it('records the tool tab and the scope (never the preset name) of the screen it came from', () => {
    const settings = createSettingsEngine();
    const { target } = render({ settings, defaultPresetId: 'p1' });
    click(q(target, '[data-tool-id="tuner"]'));
    menu(target, 'open-feedback');
    const text = q(document.body, '[data-testid="feedback-preview"]')?.textContent ?? '';
    expect(text).toContain('Screen: a preset, tab: tuner');
    expect(text).not.toContain('Guitar');
  });
});

describe('Shell', () => {
  it("gives a tab another tool's mini strip, in that tool's scope of the same preset (T21)", () => {
    const withMini = tools.map((x) =>
      x.id === 'drone'
        ? { ...x, mini: TestMini as never }
        : x.id === 'tuner'
          ? { ...x, component: MiniHost as never }
          : x,
    );
    const { target } = render({ tools: withMini, defaultPresetId: 'p1' });
    click(q(target, '[data-tool-id="tuner"]'));
    const mini = q(target, '[data-testid="test-mini"]');
    expect(mini?.dataset.tool).toBe('drone');
    expect(mini?.dataset.host).toBe('tuner');
    expect(JSON.parse(mini?.dataset.scope ?? '{}')).toEqual({ preset: 'p1', tool: 'drone' });
    expect(q(target, '[data-testid="mini-missing"]')?.textContent).toBe('no');
    expect(q(target, '[data-testid="mini-own"]')?.textContent).toBe('no');
  });

  it('lists All tools and presets on the launch screen', () => {
    const { target } = render();
    expect(q(target, '[data-testid="launch-all"]')).not.toBeNull();
    expect(q(target, '[data-testid="launch-preset-p1"]')?.textContent).toContain('Guitar');
    expect(q(target, '[role="tablist"]')).toBeNull();
  });

  it('opens All tools with every tool as a tab, in order', () => {
    const { target } = render();
    click(q(target, '[data-testid="launch-all"]'));
    const tabs = [...target.querySelectorAll('[role="tab"]')];
    expect(tabs.map((t) => (t as HTMLElement).dataset.toolId)).toEqual([
      'tuner',
      'metronome',
      'drone',
    ]);
    expect(q(target, '[data-testid="tool-panel"]')?.textContent).toContain('tuner');
  });

  it('opens a preset with its own tools and switches tabs', () => {
    const { target } = render();
    click(q(target, '[data-testid="launch-preset-p1"]'));
    const tabs = [...target.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(tabs.map((t) => t.dataset.toolId)).toEqual(['drone', 'tuner']);
    click(tabs[1] ?? null);
    expect(q(target, '[data-testid="tool-panel"]')?.textContent).toContain('tuner');
  });

  it('skips the launch screen with a default preset', () => {
    const { target } = render({ defaultPresetId: 'p1' });
    expect(q(target, '[data-testid="launch-all"]')).toBeNull();
    expect(target.querySelectorAll('[role="tab"]')).toHaveLength(2);
  });

  it('ignores a default preset that does not exist', () => {
    const { target } = render({ defaultPresetId: 'gone' });
    expect(q(target, '[data-testid="launch-all"]')).not.toBeNull();
  });

  it('switches preset from the top bar and reports the tool left', () => {
    const onToolLeft = vi.fn();
    const { target } = render({ defaultPresetId: 'p1', onToolLeft });
    menu(target, 'switch-all');
    expect(target.querySelectorAll('[role="tab"]')).toHaveLength(3);
    expect(onToolLeft).toHaveBeenCalledWith('drone');
  });

  it('shows the quick language switch only with more than one language', () => {
    const many = render();
    expect(q(many.target, '[data-testid="lang-es"]')).not.toBeNull();
    click(q(many.target, '[data-testid="lang-es"]'));
    expect(many.onLanguage).toHaveBeenCalledWith('es');
    if (app) unmount(app);
    app = undefined;
    const one = render({ languages: ['en'] });
    expect(q(one.target, '[data-testid="lang-es"]')).toBeNull();
    expect(q(one.target, '[role="group"]')).toBeNull();
  });

  it('names the tool on screen in the top bar, else the app (T32)', () => {
    const { target } = render({ defaultPresetId: 'p1' });
    const title = () => q(target, '[data-testid="topbar-title"]')?.textContent;
    const t = createTranslate(() => 'en', allTables);
    expect(title()).toBe(t('drone.name'));
    click(q(target, '[data-tool-id="tuner"]'));
    expect(title()).toBe(t('tuner.name'));
    menu(target, 'switch-launch');
    expect(title()).toBe('Music Training');
  });

  it('keeps the tab bar horizontally scrollable', () => {
    const { target } = render({ defaultPresetId: 'p1' });
    expect(q(target, '[role="tablist"]')).not.toBeNull();
    // Overflow styles live in TabBar.svelte; jsdom does not apply component CSS, so e2e checks it.
  });

  it('reports when a tool tab is shown', () => {
    const onToolShown = vi.fn();
    const { target } = render({ onToolShown });
    flushSync();
    expect(onToolShown).toHaveBeenLastCalledWith(false);
    click(q(target, '[data-testid="launch-all"]'));
    expect(onToolShown).toHaveBeenLastCalledWith(true);
  });

  describe('modes, presets and All tools (T07)', () => {
    function withPresets() {
      const settings = createSettingsEngine();
      settings.register(toolMode);
      settings.register(defaultPreset);
      let n = 0;
      const api = createPresets({ settings, newId: () => `q${++n}` });
      return { settings, api };
    }
    const mode = (target: Element) => q(target, '[data-testid="mode"]')?.textContent;

    it('All tools keeps the tool list locked: every tool, no edit controls', () => {
      const { settings, api } = withPresets();
      const { target } = render({ settings, presetsApi: api, presets: [] });
      click(q(target, '[data-testid="launch-all"]'));
      expect(target.querySelectorAll('[role="tab"]')).toHaveLength(3);
      expect(inMenu(target, 'open-presets')).not.toBeNull();
      // The only preset UI is the manager, which edits presets, never the All tools list.
      menu(target, 'open-presets');
      expect(q(document.body, '[data-testid="preset-row-q1"]')).toBeNull();
      expect(target.querySelectorAll('[role="tab"]')).toHaveLength(3);
    });

    it('remembers a tool mode in All tools across a view change', () => {
      const { settings, api } = withPresets();
      const { target } = render({ settings, presetsApi: api, presets: [] });
      click(q(target, '[data-testid="launch-all"]'));
      expect(mode(target)).toBe('a');
      click(q(target, '[data-testid="pick-mode-b"]'));
      expect(mode(target)).toBe('b');
      menu(target, 'switch-launch');
      click(q(target, '[data-testid="launch-all"]'));
      expect(mode(target)).toBe('b');
      expect(settings.get(toolMode, { tool: 'tuner' })).toBe('b');
    });

    it('a preset keeps its own mode, saved from All tools, apart from All tools', async () => {
      const { settings, api } = withPresets();
      await settings.set(toolMode, 'tool', 'b', { tool: 'tuner' });
      const p = await api.saveAs({ name: 'T', toolIds: ['tuner'], source: { kind: 'all' } });
      const { target } = render({
        settings,
        presetsApi: api,
        presets: [{ id: p.id, name: 'T', toolIds: ['tuner'] }],
        defaultPresetId: p.id,
      });
      expect(mode(target)).toBe('b');
      await settings.set(toolMode, 'tool', 'a', { tool: 'tuner' });
      expect(settings.get(toolMode, { preset: p.id, tool: 'tuner' })).toBe('b');
    });

    it('ignores a stored mode the tool does not have', async () => {
      const { settings, api } = withPresets();
      await settings.set(toolMode, 'tool', 'zzz', { tool: 'tuner' });
      const { target } = render({ settings, presetsApi: api, presets: [] });
      click(q(target, '[data-testid="launch-all"]'));
      expect(mode(target)).toBe('a');
    });

    it('goes back to the launch screen when the preset in use disappears', () => {
      const { target } = render({ defaultPresetId: 'p1' });
      expect(target.querySelectorAll('[role="tab"]')).toHaveLength(2);
      if (app) unmount(app);
      app = undefined;
      const stillThere = render({ defaultPresetId: 'p1', presets: [] });
      expect(q(stillThere.target, '[data-testid="launch-all"]')).not.toBeNull();
    });
  });

  it('opens the import preview for a #share= link and removes the fragment on close', async () => {
    const a = createSettingsEngine();
    a.register(toolMode);
    const text = await encodePayload({
      app: 'mustrain',
      v: 1,
      name: 'FromLink',
      tools: ['tuner'],
      entries: [{ id: 'core.toolMode', level: 'tool', tool: 'tuner', value: 'b' }],
    });
    history.replaceState(null, '', `/mustrain/#share=${text}`);
    const settings = createSettingsEngine();
    settings.register(toolMode);
    const presetsApi = createPresets({ settings, newId: () => 'n1' });
    const { target } = render({ settings, presetsApi });
    await new Promise((r) => setTimeout(r, 20));
    flushSync();
    expect(
      (q(target.ownerDocument.body, '[data-testid="import-name"]') as HTMLInputElement).value,
    ).toBe('FromLink');
    expect(presetsApi.list()).toHaveLength(0);
    click(q(target.ownerDocument.body, '[data-testid="import-cancel"]'));
    expect(window.location.hash).toBe('');
    expect(q(target.ownerDocument.body, '[data-testid="import-dialog"]')).toBeNull();
  });

  it('reaches the settings file and history from Storage and backup, not from the menu (D29)', async () => {
    const body = document.body;
    const drawer = async (target: Element) => {
      menu(target, 'open-settings');
      click(q(body, '[data-drawer="storage"]'));
      await new Promise((r) => setTimeout(r, 20));
      flushSync();
    };
    const none = render({ settings: createSettingsEngine() });
    expect(inMenu(none.target, 'open-settings-file')).toBeNull();
    await drawer(none.target);
    expect(q(body, '[data-testid="open-settings-file"]')).toBeNull();
    expect(q(body, '[data-testid="open-history"]')).toBeNull();
    unmount(app as ReturnType<typeof mount>);
    app = undefined;
    body.innerHTML = '';
    window.history.replaceState(null, '', window.location.pathname);

    const storage = createStubStorage();
    const settings = createSettingsEngine();
    const presetsApi = createPresets({ settings });
    const settingsHistory = createSettingsHistory({ settings, presets: presetsApi, storage });
    const { target } = render({ settings, presetsApi, settingsHistory });
    expect(inMenu(target, 'open-settings-file')).toBeNull();
    await drawer(target);
    click(q(body, '[data-testid="open-settings-file"]'));
    expect(q(body, '[data-testid="sf-dialog"]')).not.toBeNull();
    click(q(body, '[data-testid="sf-history"]'));
    expect(q(body, '[data-testid="hm-dialog"]')).not.toBeNull();
    click(q(body, '[data-testid="hm-close"]'));
    expect(q(body, '[data-testid="hm-dialog"]')).toBeNull();
    click(q(body, '[data-testid="sf-close"]'));
    expect(q(body, '[data-testid="sf-dialog"]')).toBeNull();
    // The history manager also opens straight from its own entry.
    click(q(body, '[data-testid="open-history"]'));
    expect(q(body, '[data-testid="hm-dialog"]')).not.toBeNull();
    expect(q(body, '[data-testid="sf-dialog"]')).toBeNull();
    click(q(body, '[data-testid="hm-close"]'));
    expect(q(body, '[data-testid="settings-screen"]')).not.toBeNull();
  });

  it('opens the backup dialog from Save and from Restore (focus on its restore part)', async () => {
    const body = document.body;
    const storage = createStubStorage();
    const { target } = render({ settings: createSettingsEngine(), storage });
    menu(target, 'open-settings');
    click(q(body, '[data-drawer="storage"]'));
    await new Promise((r) => setTimeout(r, 20));
    flushSync();
    click(q(body, '[data-testid="open-backup"]'));
    expect(q(body, '[data-testid="backup-dialog"]')).not.toBeNull();
    click(q(body, '[data-testid="backup-close"]'));
    expect(q(body, '[data-testid="backup-dialog"]')).toBeNull();
    await tick();
    expect(document.activeElement).toBe(q(body, '[data-testid="open-backup"]'));
    click(q(body, '[data-testid="open-restore"]'));
    await tick();
    flushSync();
    expect(q(body, '[data-testid="backup-dialog"]')).not.toBeNull();
    expect(document.activeElement).toBe(q(body, '[data-testid="restore-file"]'));
  });
  it('opens the cleanup helper from the settings data space, and only with storage', async () => {
    const body = document.body;
    const settings = createSettingsEngine();
    const none = render({ settings });
    menu(none.target, 'open-settings');
    click(q(body, '[data-drawer="storage"]'));
    expect(q(body, '[data-testid="open-cleanup"]')).toBeNull();
    unmount(app as ReturnType<typeof mount>);
    app = undefined;
    body.innerHTML = '';

    const storage = createStubStorage();
    const { target } = render({ settings: createSettingsEngine(), storage });
    // The first shell's settings are still in the address bar.
    window.history.replaceState(null, '', window.location.pathname);
    menu(target, 'open-settings');
    click(q(body, '[data-drawer="storage"]'));
    await new Promise((r) => setTimeout(r, 20));
    flushSync();
    click(q(body, '[data-testid="open-cleanup"]'));
    expect(q(body, '[data-testid="cleanup-helper"]')).not.toBeNull();
    click(q(body, '[data-testid="cleanup-close"]'));
    expect(q(body, '[data-testid="cleanup-helper"]')).toBeNull();
    // Settings stay open underneath.
    expect(q(body, '[data-testid="settings-screen"]')).not.toBeNull();
  });

  it('lets a tool open the cleanup helper when the space limit blocks a recording', () => {
    const body = document.body;
    const blocked = { ...tool('recorder'), component: BlockedTool as never };
    const { target } = render({ tools: [blocked], storage: createStubStorage() });
    click(q(target, '[data-testid="launch-all"]'));
    expect(q(body, '[data-testid="space-blocked"]')).not.toBeNull();
    click(q(body, '[data-testid="space-blocked-open"]'));
    expect(q(body, '[data-testid="cleanup-helper"]')).not.toBeNull();
  });

  it('offers no cleanup button to a blocked tool when there is no storage', () => {
    const body = document.body;
    const blocked = { ...tool('recorder'), component: BlockedTool as never };
    const { target } = render({ tools: [blocked] });
    click(q(target, '[data-testid="launch-all"]'));
    expect(q(body, '[data-testid="space-blocked"]')).not.toBeNull();
    expect(q(body, '[data-testid="space-blocked-open"]')).toBeNull();
  });

  it('hands data from one tool to another by pointer, opening its tab (T23 "Open in looper")', () => {
    const body = document.body;
    const probes = ['recorder', 'looper', 'tuner'].map((id) => ({
      ...tool(id),
      component: HandoffProbe as never,
    }));
    // The preset has the recorder but not the looper: the looper opens in All tools.
    const { target } = render({
      tools: probes,
      presets: [{ id: 'p1', name: 'Rec', toolIds: ['recorder', 'tuner'] }],
      defaultPresetId: 'p1',
      storage: createStubStorage(),
    });
    const text = (id: string) => q(body, `[data-testid="${id}"]`)?.textContent ?? '';
    expect(text('handoff-tool')).toBe('recorder');
    expect(text('handoff-storage')).toBe('yes');
    expect(text('handoff-can')).toBe('ynn');
    click(q(body, '[data-testid="handoff-send-missing"]'));
    expect(text('handoff-sent')).toBe('false');
    expect(text('handoff-tool')).toBe('recorder');
    click(q(body, '[data-testid="handoff-send"]'));
    flushSync();
    expect(text('handoff-tool')).toBe('looper');
    expect(text('handoff-received')).toBe('c1-9-abc:Take 1');
    expect(q(target, '[role="tab"][aria-selected="true"]')?.textContent).toMatch(/looper/i);
    // Delivered once only: back to the recorder and to the looper again, nothing new.
    const tabs = () => [...target.querySelectorAll<HTMLElement>('[role="tab"]')];
    click(tabs()[0] ?? null);
    expect(text('handoff-tool')).toBe('recorder');
    click(tabs()[1] ?? null);
    expect(text('handoff-tool')).toBe('looper');
    expect(text('handoff-received')).toBe('');
  });

  it('gives tools no storage when the shell has none', () => {
    const probe = { ...tool('recorder'), component: HandoffProbe as never };
    const { target } = render({ tools: [probe] });
    click(q(target, '[data-testid="launch-all"]'));
    expect(q(document.body, '[data-testid="handoff-storage"]')?.textContent).toBe('no');
  });
});
