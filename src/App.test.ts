import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import App from './App.svelte';
import { createPresets } from './core/presets';
import { createSettingsEngine, createStubSettings } from './core/settings';

function stubProps() {
  const settings = createStubSettings();
  return { settings, presets: createPresets({ settings }) };
}

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
});
const q = (el: Element, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = (el: HTMLElement | null) => {
  el?.click();
  flushSync();
};

describe('App', () => {
  it('runs the first-launch language flow, then shows the launch screen in that language', () => {
    const target = document.createElement('div');
    document.body.append(target);
    app = mount(App, { target, props: stubProps() });
    flushSync();
    expect(q(target, 'first-launch')).not.toBeNull();
    expect(q(target, 'launch-all')).toBeNull();
    click(q(target, 'first-lang-es'));
    click(q(target, 'first-next'));
    click(q(target, 'extra-lang-fr'));
    click(q(target, 'first-done'));
    expect(q(target, 'launch-all')?.textContent).toContain('Todas las herramientas');
    // Quick switch shows the enabled languages only: ES (default) and FR.
    expect(q(target, 'lang-es')).not.toBeNull();
    expect(q(target, 'lang-fr')).not.toBeNull();
    expect(q(target, 'lang-en')).toBeNull();
    click(q(target, 'lang-fr'));
    expect(q(target, 'launch-all')?.textContent).toContain('Tous les outils');
  });

  it('sets the page language (<html lang>) to the language shown', () => {
    const target = document.createElement('div');
    document.body.append(target);
    app = mount(App, { target, props: stubProps() });
    flushSync();
    expect(document.documentElement.lang).toBe('en');
    click(q(target, 'first-lang-es'));
    expect(document.documentElement.lang).toBe('es');
    click(q(target, 'first-next'));
    click(q(target, 'extra-lang-fr'));
    click(q(target, 'first-done'));
    click(q(target, 'lang-fr'));
    expect(document.documentElement.lang).toBe('fr');
  });

  it('with no additional language there is no quick switch', () => {
    const target = document.createElement('div');
    document.body.append(target);
    app = mount(App, { target, props: stubProps() });
    flushSync();
    click(q(target, 'first-next'));
    click(q(target, 'first-done'));
    expect(q(target, 'launch-all')).not.toBeNull();
    expect(q(target, 'lang-en')).toBeNull();
  });

  it('skips the first-launch flow when the language setup was saved', () => {
    const target = document.createElement('div');
    document.body.append(target);
    const settings = createSettingsEngine({
      entries: [
        { id: 'core.language', level: 'app', scope: {}, value: 'fr' },
        { id: 'core.language.setupDone', level: 'app', scope: {}, value: true },
      ],
    });
    app = mount(App, { target, props: { settings, presets: createPresets({ settings }) } });
    flushSync();
    expect(q(target, 'first-launch')).toBeNull();
    expect(q(target, 'launch-all')?.textContent).toContain('Tous les outils');
  });

  it('opens the detailed settings menu from the top bar', () => {
    const target = document.createElement('div');
    document.body.append(target);
    const settings = createStubSettings();
    app = mount(App, { target, props: { settings, presets: createPresets({ settings }) } });
    flushSync();
    click(q(target, 'first-next'));
    click(q(target, 'first-done'));
    click(q(target, 'open-settings'));
    expect(q(target, 'settings-screen')).not.toBeNull();
    click(q(target, 'settings-close'));
    expect(q(target, 'settings-screen')).toBeNull();
  });

  it('language changed in the settings menu applies at once (SPEC §13 D6)', () => {
    const target = document.createElement('div');
    document.body.append(target);
    app = mount(App, { target, props: stubProps() });
    flushSync();
    click(q(target, 'first-next'));
    click(q(target, 'first-done'));
    click(q(target, 'open-settings'));
    const select = target.querySelector<HTMLSelectElement>('[data-setting="core.language"] select');
    if (!select) throw new Error('no language row');
    select.value = 'es';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    click(q(target, 'settings-close'));
    expect(q(target, 'launch-all')?.textContent).toContain('Todas las herramientas');
  });

  it('follows the settings when they are replaced from the history (language, first-launch flag)', () => {
    const target = document.createElement('div');
    document.body.append(target);
    const settings = createStubSettings();
    app = mount(App, { target, props: { settings, presets: createPresets({ settings }) } });
    flushSync();
    expect(q(target, 'first-launch')).not.toBeNull();
    settings.reload([
      { id: 'core.language', level: 'app', scope: {}, value: 'es' },
      { id: 'core.language.setupDone', level: 'app', scope: {}, value: true },
    ]);
    flushSync();
    expect(q(target, 'first-launch')).toBeNull();
    expect(q(target, 'launch-all')?.textContent).toContain('Todas las herramientas');
    settings.reload([
      { id: 'core.language', level: 'app', scope: {}, value: 'fr' },
      { id: 'core.language.setupDone', level: 'app', scope: {}, value: true },
    ]);
    flushSync();
    expect(q(target, 'launch-all')?.textContent).toContain('Tous les outils');
  });

  it('picking an additional language as default removes it from the additional ones (SPEC §13 D15)', async () => {
    const target = document.createElement('div');
    document.body.append(target);
    const settings = createSettingsEngine({
      entries: [
        { id: 'core.language', level: 'app', scope: {}, value: 'en' },
        { id: 'core.language.extra', level: 'app', scope: {}, value: ['es', 'fr'] },
        { id: 'core.language.setupDone', level: 'app', scope: {}, value: true },
      ],
    });
    app = mount(App, { target, props: { settings, presets: createPresets({ settings }) } });
    flushSync();
    click(q(target, 'open-settings'));
    const select = target.querySelector<HTMLSelectElement>('[data-setting="core.language"] select');
    if (!select) throw new Error('no language row');
    select.value = 'fr';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(settings.get('core.language')).toBe('fr');
    expect(settings.get('core.language.extra')).toEqual(['es']);
    const boxes = [
      ...target.querySelectorAll<HTMLInputElement>(
        '[data-setting="core.language.extra"] input[type="checkbox"]',
      ),
    ];
    expect(boxes.map((b) => [b.value, b.checked])).toEqual([
      ['en', false],
      ['es', true],
    ]);
  });
});
