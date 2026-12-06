import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import FirstLaunch from './FirstLaunch.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
});

function render() {
  const target = document.createElement('div');
  document.body.append(target);
  const state = $state({ language: 'en' });
  const onFinish = vi.fn();
  const t = createTranslate(() => state.language, allTables);
  app = mount(FirstLaunch, {
    target,
    props: {
      t,
      get language() {
        return state.language;
      },
      onPickLanguage: (code: string) => (state.language = code),
      onFinish,
    },
  });
  flushSync();
  return { target, onFinish };
}
const q = (el: Element, id: string) => el.querySelector<HTMLInputElement>(`[data-testid="${id}"]`);
const click = (el: HTMLElement | null) => {
  el?.click();
  flushSync();
};

describe('first-launch language flow', () => {
  it('starts in English and switches the screen on tap', () => {
    const { target } = render();
    expect(target.querySelector('h1')?.textContent).toBe('Pick your default language');
    click(q(target, 'first-lang-fr'));
    expect(target.querySelector('h1')?.textContent).toBe('Choisissez votre langue par défaut');
    expect(q(target, 'first-lang-fr')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('then offers optional additional languages; the default is fixed', () => {
    const { target, onFinish } = render();
    click(q(target, 'first-lang-es'));
    click(q(target, 'first-next'));
    expect(q(target, 'extra-lang-es')?.disabled).toBe(true);
    expect(q(target, 'extra-lang-es')?.checked).toBe(true);
    expect(q(target, 'extra-lang-fr')?.checked).toBe(false);
    click(q(target, 'extra-lang-fr'));
    click(q(target, 'first-done'));
    expect(onFinish).toHaveBeenCalledWith(['fr']);
  });

  it('can be skipped with no additional languages', () => {
    const { target, onFinish } = render();
    click(q(target, 'first-next'));
    expect(q(target, 'first-done')?.textContent?.trim()).toBe('Skip');
    click(q(target, 'first-done'));
    expect(onFinish).toHaveBeenCalledWith([]);
  });
});
