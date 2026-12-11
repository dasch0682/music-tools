import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import AppMenu from './AppMenu.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

function render(extra: Record<string, unknown> = {}) {
  const onSwitch = vi.fn();
  const onHandsFree = vi.fn();
  const onSettings = vi.fn();
  app = mount(AppMenu, {
    target: document.body,
    props: {
      presets: [{ id: 'p1', name: 'Guitar' }],
      value: 'all',
      t: createTranslate(() => 'en', allTables),
      onSwitch,
      onHandsFree,
      onSettings,
      ...extra,
    },
  });
  flushSync();
  return { onSwitch, onHandsFree, onSettings };
}
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = (id: string) => {
  q(id)?.click();
  flushSync();
};
const stubPointer = (fine: boolean | undefined) =>
  vi.stubGlobal(
    'matchMedia',
    fine === undefined
      ? undefined
      : vi.fn((query: string) => ({ matches: fine && query === '(any-pointer: fine)' })),
  );

describe('AppMenu (T32, T42)', () => {
  it('has Hands-free whatever the pointer type (SPEC §13 D28)', () => {
    for (const fine of [true, false, undefined]) {
      stubPointer(fine);
      render();
      click('open-menu');
      expect(q('open-handsfree'), String(fine)).not.toBeNull();
      expect(q('open-settings')).not.toBeNull();
      if (app) unmount(app);
      app = undefined;
      document.body.innerHTML = '';
    }
  });

  it('holds only the preset switcher, presets, hands-free, feedback and settings (SPEC §13 D29)', () => {
    render({ onPresets: vi.fn(), onFeedback: vi.fn() });
    click('open-menu');
    const items = [...document.querySelectorAll<HTMLElement>('.actions [data-testid]')].map(
      (b) => b.dataset.testid,
    );
    expect(items).toEqual(['open-presets', 'open-handsfree', 'open-feedback', 'open-settings']);
    expect(q('switch-all')).not.toBeNull();
    for (const id of ['open-backup', 'open-restore', 'open-settings-file', 'open-history']) {
      expect(q(id), id).toBeNull();
    }
  });

  it('leaves Hands-free out only when no tool is shown (no handler)', () => {
    render({ onHandsFree: undefined });
    click('open-menu');
    expect(q('open-handsfree')).toBeNull();
  });

  it('no source file under src/ asks matchMedia about the pointer type', () => {
    const files = import.meta.glob<string>(
      ['/src/**/*.ts', '/src/**/*.svelte', '!/src/**/*.test.ts'],
      {
        eager: true,
        query: '?raw',
        import: 'default',
      },
    );
    expect(Object.keys(files).length).toBeGreaterThan(50);
    const offenders = Object.entries(files)
      .filter(
        ([, text]) =>
          /matchMedia\([^)]*pointer/i.test(text) ||
          /\((any-)?pointer: *(fine|coarse|none)\)/.test(text),
      )
      .map(([file]) => file);
    expect(offenders).toEqual([]);
  });

  it('exposes aria-expanded, and Escape closes it and focuses the button', () => {
    render();
    const button = q('open-menu') as HTMLElement;
    expect(button.getAttribute('aria-expanded')).toBe('false');
    click('open-menu');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    q('open-settings')?.focus();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    flushSync();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(q('open-settings')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('offers only the items that have a handler, runs one and closes', () => {
    const { onSettings } = render();
    click('open-menu');
    for (const id of ['open-presets', 'open-backup', 'open-settings-file', 'open-feedback']) {
      expect(q(id), id).toBeNull();
    }
    click('open-settings');
    expect(onSettings).toHaveBeenCalledOnce();
    expect(q('app-menu')?.hidden).toBe(true);
  });

  it('switches view and marks the current one', () => {
    const { onSwitch } = render();
    click('open-menu');
    expect(q('switch-all')?.getAttribute('aria-current')).toBe('page');
    expect(q('switch-preset-p1')?.getAttribute('aria-current')).toBeNull();
    click('switch-preset-p1');
    expect(onSwitch).toHaveBeenCalledWith('preset:p1');
  });

  it('closes on a tap on the backdrop and when focus leaves it', () => {
    render();
    click('open-menu');
    click('menu-backdrop');
    expect(q('app-menu')?.hidden).toBe(true);
    const outside = document.body.appendChild(document.createElement('button'));
    click('open-menu');
    q('open-settings')?.focus();
    outside.focus();
    flushSync();
    expect(q('app-menu')?.hidden).toBe(true);
  });
});
