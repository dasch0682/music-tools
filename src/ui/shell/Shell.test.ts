import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import type { ToolDefinition } from '../../core/tools';
import Shell from './Shell.svelte';
import Probe from './TestTool.svelte';
import { allTables, createTranslate } from '../../core/i18n';
import type { PresetSummary } from './types';

const tool = (id: string): ToolDefinition => ({
  id,
  nameKey: `${id}.name`,
  icon: Probe as never,
  features: [{ id: 'main', labelKey: `${id}.main`, level: 'basic' }],
  settings: [],
  component: Probe as never,
});
const tools = ['tuner', 'metronome', 'drone'].map(tool);
const presets: PresetSummary[] = [{ id: 'p1', name: 'Guitar', toolIds: ['drone', 'tuner'] }];

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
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

describe('Shell', () => {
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
    const select = q(target, '[data-testid="preset-switcher"]') as HTMLSelectElement;
    select.value = 'all';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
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
});
