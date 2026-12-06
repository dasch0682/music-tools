import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import App from './App.svelte';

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
    app = mount(App, { target });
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

  it('with no additional language there is no quick switch', () => {
    const target = document.createElement('div');
    document.body.append(target);
    app = mount(App, { target });
    flushSync();
    click(q(target, 'first-next'));
    click(q(target, 'first-done'));
    expect(q(target, 'launch-all')).not.toBeNull();
    expect(q(target, 'lang-en')).toBeNull();
  });
});
