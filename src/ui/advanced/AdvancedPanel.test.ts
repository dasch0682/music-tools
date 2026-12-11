import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { createTranslate, allTables } from '../../core/i18n';
import type { ToolFeatures } from '../../core/tools';
import AdvancedPanel from './AdvancedPanel.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

function render(opts: { visible?: string[]; always?: boolean } = {}) {
  const visible = new Set(opts.visible ?? ['a']);
  const listeners: (() => void)[] = [];
  const features: ToolFeatures = {
    isVisible: (id) => visible.has(id),
    visibleBasic: () => [],
    visibleAdvanced: () => [],
    subscribe: (fn) => (listeners.push(fn), () => undefined),
  };
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(AdvancedPanel, {
    target,
    props: {
      t: createTranslate(() => 'en', allTables),
      tool: 'Tuner',
      features,
      ids: ['a'],
      always: opts.always ?? false,
      children: createRawSnippet(() => ({
        render: () =>
          '<div><button data-testid="first">1</button><input data-testid="last" /></div>',
      })),
    },
  });
  flushSync();
  return {
    target,
    hide: () => {
      visible.clear();
      listeners.forEach((fn) => fn());
      flushSync();
    },
  };
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const overlay = () => q('advanced-panel')?.parentElement as HTMLElement;
const key = (k: string, shiftKey = false) => {
  const e = new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true });
  (document.activeElement ?? document.body).dispatchEvent(e);
  flushSync();
  return e;
};
const open = async () => {
  q('advanced-open')?.click();
  await vi.waitFor(() => expect(document.activeElement).toBe(q('advanced-close')));
};

describe('AdvancedPanel (T34)', () => {
  it('is closed with its content mounted, opens in one click and has an accessible name', async () => {
    render();
    expect(overlay().hidden).toBe(true);
    expect(q('first')).not.toBeNull();
    expect(q('advanced-open')?.getAttribute('aria-expanded')).toBe('false');
    await open();
    expect(overlay().hidden).toBe(false);
    expect(q('advanced-open')?.getAttribute('aria-expanded')).toBe('true');
    const panel = q('advanced-panel');
    expect(panel?.getAttribute('role')).toBe('dialog');
    expect(panel?.getAttribute('aria-modal')).toBe('true');
    const name = document.getElementById(panel?.getAttribute('aria-labelledby') ?? '');
    expect(name?.textContent).toBe('Advanced settings: Tuner');
  });

  it.each([
    ['the close button', () => q('advanced-close')?.click()],
    ['the backdrop', () => q('advanced-backdrop')?.click()],
    ['Escape', () => key('Escape')],
  ])('closes with %s and returns focus to the button', async (_, close) => {
    render();
    await open();
    close();
    flushSync();
    expect(overlay().hidden).toBe(true);
    expect(document.activeElement).toBe(q('advanced-open'));
  });

  it('keeps Tab inside the panel', async () => {
    render();
    await open();
    q('last')?.focus();
    expect(key('Tab').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(q('advanced-close'));
    expect(key('Tab', true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(q('last'));
  });

  it('has no button when its features are hidden, unless it has other content', () => {
    const { hide } = render();
    expect(q('advanced-open')).not.toBeNull();
    hide();
    expect(q('advanced-open')).toBeNull();
    if (app) unmount(app);
    app = undefined;
    document.body.innerHTML = '';
    render({ visible: [], always: true });
    expect(q('advanced-open')).not.toBeNull();
  });

  it('leaves nothing behind in the page when removed', () => {
    render();
    if (app) unmount(app);
    app = undefined;
    expect(q('advanced-panel')).toBeNull();
  });
});
