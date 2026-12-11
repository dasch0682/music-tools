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
  // The settings are a hash route: do not leave the next test on it.
  window.history.replaceState(null, '', window.location.pathname);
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
    click(q(target, 'open-menu'));
    click(q(target, 'open-settings'));
    expect(q(target, 'settings-screen')).not.toBeNull();
    click(q(target, 'settings-close'));
    expect(q(target, 'settings-screen')).toBeNull();
  });

  it('marking another default language in the settings menu applies at once (SPEC §13 D6, D16)', () => {
    const target = document.createElement('div');
    document.body.append(target);
    app = mount(App, { target, props: stubProps() });
    flushSync();
    click(q(target, 'first-next'));
    click(q(target, 'first-done'));
    click(q(target, 'open-menu'));
    click(q(target, 'open-settings'));
    click(target.querySelector('[data-drawer="language"]'));
    const radio = target.querySelector<HTMLInputElement>(
      '[data-setting="core.language.enabled"] input[type="radio"][value="es"]',
    );
    if (!radio) throw new Error('no language row');
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    click(q(target, 'settings-close'));
    expect(q(target, 'launch-all')?.textContent).toContain('Todas las herramientas');
    // es was not enabled: marking it enabled it, English stays enabled.
    expect(q(target, 'lang-en')).not.toBeNull();
    expect(q(target, 'lang-es')).not.toBeNull();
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

  it('quick switch moves the default and keeps every other language enabled (SPEC §13 D16)', () => {
    const target = document.createElement('div');
    document.body.append(target);
    const settings = createSettingsEngine({
      entries: [
        { id: 'core.language', level: 'app', scope: {}, value: 'es' },
        { id: 'core.language.enabled', level: 'app', scope: {}, value: ['es', 'fr'] },
        { id: 'core.language.setupDone', level: 'app', scope: {}, value: true },
      ],
    });
    app = mount(App, { target, props: { settings, presets: createPresets({ settings }) } });
    flushSync();
    const buttons = () =>
      [...target.querySelectorAll<HTMLElement>('[data-testid^="lang-"]')].map((b) => [
        b.dataset.testid,
        b.getAttribute('aria-pressed'),
      ]);
    expect(buttons()).toEqual([
      ['lang-es', 'true'],
      ['lang-fr', 'false'],
    ]);
    click(q(target, 'lang-fr'));
    expect(settings.get('core.language')).toBe('fr');
    expect(settings.get('core.language.enabled')).toEqual(['es', 'fr']);
    expect(q(target, 'launch-all')?.textContent).toContain('Tous les outils');
    // Same order, only the cursor moved.
    expect(buttons()).toEqual([
      ['lang-es', 'false'],
      ['lang-fr', 'true'],
    ]);
    click(q(target, 'lang-es'));
    expect(settings.get('core.language')).toBe('es');
    expect(settings.get('core.language.enabled')).toEqual(['es', 'fr']);
  });

  it('first launch stores the default plus the picked languages as one list', () => {
    const target = document.createElement('div');
    document.body.append(target);
    const settings = createStubSettings();
    app = mount(App, { target, props: { settings, presets: createPresets({ settings }) } });
    flushSync();
    click(q(target, 'first-lang-fr'));
    click(q(target, 'first-next'));
    click(q(target, 'extra-lang-en'));
    click(q(target, 'first-done'));
    expect(settings.get('core.language')).toBe('fr');
    expect(settings.get('core.language.enabled')).toEqual(['en', 'fr']);
  });
});
