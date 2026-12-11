import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { createSettingsHistory } from '../../core/history';
import { createPresets, toolMode } from '../../core/presets';
import { createStubStorage } from '../../core/storage';
import { encodePayload } from '../../core/sharing';
import { createSettingsEngine } from '../../core/settings';
import type { ToolDefinition } from '../../core/tools';
import Shell from './Shell.svelte';
import Probe from './TestTool.svelte';
import MiniHost from './TestMiniHost.svelte';
import TestMini from '../../core/tools/TestMini.svelte';
import { allTables, createTranslate } from '../../core/i18n';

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

describe('Shell', () => {
  it("gives a tab another tool's mini strip, in that tool's scope (T21)", () => {
    const withMini = tools.map((x) =>
      x.id === 'drone'
        ? { ...x, mini: TestMini as never }
        : x.id === 'tuner'
          ? { ...x, component: MiniHost as never }
          : x,
    );
    const { target } = render({ tools: withMini });
    click(q(target, '[data-tool-id="tuner"]'));
    const mini = q(target, '[data-testid="test-mini"]');
    expect(mini?.dataset.tool).toBe('drone');
    expect(mini?.dataset.host).toBe('tuner');
    expect(JSON.parse(mini?.dataset.scope ?? '{}')).toEqual({ tool: 'drone' });
    expect(q(target, '[data-testid="mini-missing"]')?.textContent).toBe('no');
    expect(q(target, '[data-testid="mini-own"]')?.textContent).toBe('no');
  });

  it('opens on every tool as a tab, in order, with no launch screen (D31)', () => {
    const { target } = render();
    expect(q(target, '[data-testid="launch-all"]')).toBeNull();
    const tabs = [...target.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(tabs.map((t) => t.dataset.toolId)).toEqual(['tuner', 'metronome', 'drone']);
    expect(q(target, '[data-testid="tool-panel"]')?.textContent).toContain('tuner');
    expect(inMenu(target, 'switch-all')).toBeNull();
  });

  it('switches tabs and reports the tool left', () => {
    const onToolLeft = vi.fn();
    const { target } = render({ onToolLeft });
    click(q(target, '[data-tool-id="drone"]'));
    expect(q(target, '[data-testid="tool-panel"]')?.textContent).toContain('drone');
    expect(onToolLeft).toHaveBeenCalledWith('tuner');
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

  it('names the tool on screen in the top bar (T32)', () => {
    const { target } = render();
    const title = () => q(target, '[data-testid="topbar-title"]')?.textContent;
    const t = createTranslate(() => 'en', allTables);
    expect(title()).toBe(t('tuner.name'));
    click(q(target, '[data-tool-id="drone"]'));
    expect(title()).toBe(t('drone.name'));
  });

  it('keeps the tab bar horizontally scrollable', () => {
    const { target } = render();
    expect(q(target, '[role="tablist"]')).not.toBeNull();
    // Overflow styles live in TabBar.svelte; jsdom does not apply component CSS, so e2e checks it.
  });

  it('reports when a tool tab is shown', () => {
    const onToolShown = vi.fn();
    render({ onToolShown });
    flushSync();
    expect(onToolShown).toHaveBeenLastCalledWith(true);
  });

  describe('modes and memories (T07, D31)', () => {
    function withPresets() {
      const settings = createSettingsEngine();
      settings.register(toolMode);
      let n = 0;
      const api = createPresets({ settings, newId: () => `q${++n}` });
      return { settings, api };
    }
    const mode = (target: Element) => q(target, '[data-testid="mode"]')?.textContent;
    const body = () => document.body;

    it('remembers a tool mode', () => {
      const { settings, api } = withPresets();
      const { target } = render({ settings, presetsApi: api });
      expect(mode(target)).toBe('a');
      click(q(target, '[data-testid="pick-mode-b"]'));
      expect(mode(target)).toBe('b');
      expect(settings.get(toolMode, { tool: 'tuner' })).toBe('b');
    });

    it('ignores a stored mode the tool does not have', async () => {
      const { settings, api } = withPresets();
      await settings.set(toolMode, 'tool', 'zzz', { tool: 'tuner' });
      const { target } = render({ settings, presetsApi: api });
      expect(mode(target)).toBe('a');
    });

    it('memorizes, then recalls a memory: the tool reloads its mode, the top bar names it', async () => {
      const { settings, api } = withPresets();
      const onToolLeft = vi.fn();
      const { target } = render({ settings, presetsApi: api, onToolLeft });
      click(q(target, '[data-testid="pick-mode-b"]'));
      menu(target, 'open-presets');
      const name = q(body(), '[data-testid="preset-name"]') as HTMLInputElement;
      name.value = 'Practice';
      name.dispatchEvent(new Event('input'));
      flushSync();
      click(q(body(), '[data-testid="preset-save"]'));
      await new Promise((r) => setTimeout(r, 0));
      flushSync();
      expect(api.list().map((p) => [p.name, p.toolIds])).toEqual([
        ['Practice', ['tuner', 'metronome', 'drone']],
      ]);
      click(q(body(), '[data-testid="presets-close"]'));
      await settings.set(toolMode, 'tool', 'a', { tool: 'tuner' });
      menu(target, 'open-presets');
      click(q(body(), '[data-testid="preset-recall-q1"]'));
      await new Promise((r) => setTimeout(r, 0));
      flushSync();
      expect(q(body(), '[data-testid="presets-screen"]')).toBeNull();
      expect(mode(target)).toBe('b');
      expect(settings.get(toolMode, { tool: 'tuner' })).toBe('b');
      expect(q(target, '[data-testid="topbar-memory"]')?.textContent).toBe('Memory: Practice');
      expect(onToolLeft).toHaveBeenCalledWith('tuner');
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

  it('reaches the settings file and history from the settings file drawer, not from the menu (D29)', async () => {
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
});
