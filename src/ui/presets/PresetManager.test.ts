import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { createPresets } from '../../core/presets';
import { createSettingsEngine, type SettingDef } from '../../core/settings';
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

const tempo: SettingDef<number> = {
  id: 'drone.volume',
  type: 'number',
  default: 60,
  levels: ['app', 'preset', 'tool'],
  labelKey: 'drone.volume',
};

function render() {
  const settings = createSettingsEngine();
  settings.register(tempo);
  const onRecalled = vi.fn();
  const onClose = vi.fn();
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
      t: createTranslate(() => 'en', allTables),
      onRecalled,
      onClose,
    },
  });
  flushSync();
  return { target, api, settings, onRecalled, onClose };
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
  [...target.querySelectorAll('[data-testid^="preset-row-"] .pname strong')].map(
    (e) => e.textContent,
  );

async function saveTwo(target: Element) {
  for (const name of ['One', 'Two']) {
    type(q(target, 'preset-name'), name);
    await click(q(target, 'preset-save'));
  }
}

describe('PresetManager: memories (D31)', () => {
  it('memorizes every tool under a name', async () => {
    const { target, api } = render();
    expect((q(target, 'preset-save') as HTMLButtonElement).disabled).toBe(true);
    expect(q(target, 'preset-tool-drone')).toBeNull();
    type(q(target, 'preset-name'), 'Guitar');
    await click(q(target, 'preset-save'));
    expect(api.list()).toMatchObject([{ name: 'Guitar', toolIds: ['tuner', 'drone'] }]);
    expect(names(target)).toEqual(['Guitar']);
    expect((q(target, 'preset-name') as HTMLInputElement).value).toBe('');
    expect(q(target, 'presets-done')?.textContent).toBe('“Guitar” memorized.');
  });

  it('recalls a memory, then closes', async () => {
    const { target, settings, onRecalled, onClose } = render();
    await settings.set(tempo, 'tool', 70, { tool: 'drone' });
    type(q(target, 'preset-name'), 'Soft');
    await click(q(target, 'preset-save'));
    await settings.set(tempo, 'tool', 90, { tool: 'drone' });
    await click(q(target, 'preset-recall-p1'));
    expect(settings.get(tempo, { tool: 'drone' })).toBe(70);
    expect(onRecalled).toHaveBeenCalledWith('Soft');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('updates a memory with the current values', async () => {
    const { target, settings } = render();
    type(q(target, 'preset-name'), 'Soft');
    await click(q(target, 'preset-save'));
    await settings.set(tempo, 'tool', 80, { tool: 'drone' });
    await click(q(target, 'preset-update-p1'));
    expect(settings.get(tempo, { preset: 'p1', tool: 'drone' })).toBe(80);
  });

  it('renames, reorders and deletes; no duplicate, no default preset', async () => {
    const { target, api } = render();
    await saveTwo(target);
    expect(names(target)).toEqual(['One', 'Two']);
    expect(q(target, 'preset-duplicate-p1')).toBeNull();
    expect(q(target, 'preset-default')).toBeNull();

    await click(q(target, 'preset-rename-p1'));
    type(q(target, 'preset-rename-input'), 'Uno');
    await click(q(target, 'preset-rename-ok'));
    expect(names(target)).toEqual(['Uno', 'Two']);

    await click(q(target, 'preset-down-p1'));
    expect(names(target)).toEqual(['Two', 'Uno']);
    expect((q(target, 'preset-up-p2') as HTMLButtonElement).disabled).toBe(true);

    await click(q(target, 'preset-delete-p2'));
    expect(api.list()).toHaveLength(2);
    await click(q(target, 'preset-delete-yes-p2'));
    expect(names(target)).toEqual(['Uno']);
  });
});
