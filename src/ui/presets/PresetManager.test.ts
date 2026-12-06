import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { createPresets } from '../../core/presets';
import { createSettingsEngine } from '../../core/settings';
import { defaultPreset } from '../shell/settings';
import PresetManager from './PresetManager.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
});

const tools = [
  { id: 'tuner', nameKey: 'tuner.name' },
  { id: 'drone', nameKey: 'drone.name' },
];

function render(source: { kind: 'all' } | { kind: 'preset'; id: string } = { kind: 'all' }) {
  const settings = createSettingsEngine();
  settings.register(defaultPreset);
  let n = 0;
  const api = createPresets({ settings, newId: () => `p${++n}` });
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(PresetManager, {
    target,
    props: {
      api,
      settings,
      tools,
      source,
      currentToolIds: ['tuner', 'drone'],
      t: createTranslate(() => 'en', allTables),
      onClose: () => undefined,
    },
  });
  flushSync();
  return { target, api, settings };
}
const q = (el: Element, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const tick = () => new Promise((r) => setTimeout(r, 0));
async function click(el: HTMLElement | null) {
  el?.click();
  flushSync();
  await tick();
  flushSync();
}
function type(el: HTMLElement | null, value: string) {
  const input = el as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}
const names = (target: Element) =>
  [...target.querySelectorAll('[data-testid^="preset-row-"] .pname')].map((e) => e.textContent);

async function saveTwo(target: Element) {
  for (const name of ['One', 'Two']) {
    type(q(target, 'preset-name'), name);
    await click(q(target, 'preset-save'));
  }
}

describe('PresetManager', () => {
  it('saves the current configuration as a preset with the chosen tools', async () => {
    const { target, api } = render();
    expect((q(target, 'preset-save') as HTMLButtonElement).disabled).toBe(true);
    type(q(target, 'preset-name'), 'Guitar');
    await click(q(target, 'preset-tool-drone'));
    await click(q(target, 'preset-save'));
    expect(api.list()).toMatchObject([{ name: 'Guitar', toolIds: ['tuner'] }]);
    expect(names(target)).toEqual(['Guitar']);
    expect((q(target, 'preset-name') as HTMLInputElement).value).toBe('');
  });

  it('renames, duplicates, reorders and deletes', async () => {
    const { target, api } = render();
    await saveTwo(target);
    expect(names(target)).toEqual(['One', 'Two']);

    await click(q(target, 'preset-rename-p1'));
    type(q(target, 'preset-rename-input'), 'Uno');
    await click(q(target, 'preset-rename-ok'));
    expect(names(target)).toEqual(['Uno', 'Two']);

    await click(q(target, 'preset-duplicate-p1'));
    expect(names(target)).toEqual(['Uno', 'Uno (copy)', 'Two']);

    await click(q(target, 'preset-down-p1'));
    expect(names(target)).toEqual(['Uno (copy)', 'Uno', 'Two']);
    await click(q(target, 'preset-up-p2'));
    expect(names(target)).toEqual(['Uno (copy)', 'Two', 'Uno']);
    expect((q(target, 'preset-up-p3') as HTMLButtonElement).disabled).toBe(true);

    await click(q(target, 'preset-delete-p2'));
    expect(api.list()).toHaveLength(3);
    await click(q(target, 'preset-delete-yes-p2'));
    expect(names(target)).toEqual(['Uno (copy)', 'Uno']);
  });

  it('sets the default preset, and clears it when that preset is deleted', async () => {
    const { target, settings } = render();
    await saveTwo(target);
    const select = q(target, 'preset-default') as HTMLSelectElement;
    select.value = 'p2';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(settings.get(defaultPreset)).toBe('p2');
    await click(q(target, 'preset-delete-p2'));
    await click(q(target, 'preset-delete-yes-p2'));
    expect(settings.get(defaultPreset)).toBe('');
    expect((q(target, 'preset-default') as HTMLSelectElement).value).toBe('');
  });

  it('saving from a preset says so and copies that preset', async () => {
    const { target, api, settings } = render();
    await saveTwo(target);
    if (app) unmount(app);
    app = mount(PresetManager, {
      target,
      props: {
        api,
        settings,
        tools,
        source: { kind: 'preset', id: 'p1' },
        currentToolIds: ['tuner'],
        t: createTranslate(() => 'en', allTables),
        onClose: () => undefined,
      },
    });
    flushSync();
    expect(target.textContent).toContain('current values of preset “One”');
  });
});
