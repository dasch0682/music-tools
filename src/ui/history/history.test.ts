import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { openHistory, type SettingsHistoryApi } from '../../core/history';
import { allTables, createTranslate } from '../../core/i18n';
import { openPresets, type PresetsApi } from '../../core/presets';
import {
  SETTINGS_SCHEMA_VERSION,
  buildSettingsFile,
  settingsFileText,
  type SettingsFile,
} from '../../core/schema';
import { openSettings, type SettingEntry, type SettingsApi } from '../../core/settings';
import { createStubStorage } from '../../core/storage';
import HistoryManager from './HistoryManager.svelte';
import SettingsFileDialog from './SettingsFileDialog.svelte';
import { readText } from './notices';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

const t = createTranslate(() => 'en', allTables);
const tick = () => new Promise((r) => setTimeout(r, 20));
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const qa = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
async function click(el: HTMLElement | null | undefined) {
  el?.click();
  flushSync();
  await tick();
  flushSync();
}
async function type(el: HTMLElement | null, value: string) {
  const input = el as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  await tick();
}
async function pick(text: string, name = 'mustrain-settings.mustrain-settings.json') {
  const input = q('sf-file') as HTMLInputElement;
  const file = new File([text], name, { type: 'application/json' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
  flushSync();
  await tick();
  flushSync();
}

const theme = {
  id: 'core.theme',
  type: 'enum' as const,
  default: 'system',
  levels: ['app' as const],
  labelKey: 'x',
  options: [
    { value: 'system', labelKey: 'x' },
    { value: 'dark', labelKey: 'x' },
  ],
};
const entry = (value: string): SettingEntry => ({
  id: 'core.theme',
  level: 'app',
  scope: {},
  value,
});

interface Rig {
  settings: SettingsApi;
  presets: PresetsApi;
  history: SettingsHistoryApi;
}
async function rig(): Promise<Rig> {
  const storage = createStubStorage();
  const settings = await openSettings(storage);
  settings.register(theme);
  const presets = await openPresets(storage, settings);
  let n = 0;
  const history = await openHistory(storage, settings, presets, { newId: () => `h${++n}` });
  return { settings, presets, history };
}
function mountFile(r: Rig, props: Record<string, unknown> = {}) {
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(SettingsFileDialog, {
    target,
    props: {
      history: r.history,
      t,
      onClose: () => undefined,
      onHistory: () => undefined,
      ...props,
    },
  });
  flushSync();
}
function mountManager(r: Rig, props: Record<string, unknown> = {}) {
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(HistoryManager, {
    target,
    props: { history: r.history, t, onClose: () => undefined, ...props },
  });
  flushSync();
}
const fileText = (over: Partial<SettingsFile> & Record<string, unknown> = {}) =>
  settingsFileText({
    ...buildSettingsFile({ entries: [entry('dark')], presets: [] }),
    ...over,
  } as SettingsFile);

describe('SettingsFileDialog', () => {
  it('says the file holds settings and memories only, and saves one', async () => {
    const r = await rig();
    await r.settings.set('core.theme', 'app', 'dark');
    const saveFile = vi.fn();
    mountFile(r, { saveFile });
    expect(q('sf-scope')?.textContent).toMatch(/holds your settings and memories only/);
    await click(q('sf-save'));
    expect(saveFile).toHaveBeenCalledTimes(1);
    const [file, name] = saveFile.mock.calls[0] as [Blob, string];
    expect(name).toMatch(/^mustrain-settings-\d{4}-\d{2}-\d{2}\.mustrain-settings\.json$/);
    const parsed = JSON.parse(await readText(file)) as SettingsFile;
    expect(parsed).toMatchObject({
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      entries: [entry('dark')],
    });
    expect(q('sf-saved')).not.toBeNull();
  });

  it('accept as is: replaces the settings, makes no named entry, offers undo', async () => {
    const r = await rig();
    mountFile(r);
    await pick(fileText());
    expect(q('sf-notices')).toBeNull();
    expect(q('sf-summary')?.textContent).toMatch(/1 values and 0 presets/);
    expect(q('sf-versions')?.textContent).toContain(`version ${SETTINGS_SCHEMA_VERSION}`);
    await click(q('sf-apply'));
    expect(r.settings.get('core.theme')).toBe('dark');
    expect(q('sf-done')?.textContent).toMatch(/Undo stays available/);
    expect(r.history.list().filter((i) => i.kind === 'named')).toEqual([]);
    expect(r.history.list()[0]).toMatchObject({ kind: 'safety', reason: 'accept' });
    expect(q('sf-undo')).not.toBeNull();
    await click(q('sf-undo'));
    expect(r.settings.get('core.theme')).toBe('system');
    expect(q('sf-done')?.textContent).toMatch(/Back to the settings/);
    expect(q('sf-undo')).toBeNull();
  });

  it('keep in history: asks for a name and comment, makes a named entry', async () => {
    const r = await rig();
    mountFile(r);
    await pick(fileText(), 'teacher.mustrain-settings.json');
    await click(q('sf-choice-keep'));
    expect((q('sf-name') as HTMLInputElement).value).toBe('teacher');
    await type(q('sf-name'), 'Teacher');
    await type(q('sf-comment'), 'for Monday');
    await click(q('sf-apply'));
    expect(r.settings.get('core.theme')).toBe('dark');
    const named = r.history.list().filter((i) => i.kind === 'named');
    expect(named).toHaveLength(1);
    expect(named[0]).toMatchObject({ name: 'Teacher', comment: 'for Monday' });
    expect(q('sf-done')?.textContent).toMatch(/kept in the history/);
  });

  it('keep in history needs a name', async () => {
    const r = await rig();
    mountFile(r);
    await pick(fileText());
    await click(q('sf-choice-keep'));
    await type(q('sf-name'), '  ');
    expect((q('sf-apply') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows "Upgraded from vX to vY" for an older file', async () => {
    const r = await rig();
    mountFile(r);
    await pick(fileText({ schemaVersion: 0 }));
    expect(q('sf-notices')?.textContent).toContain(
      `Upgraded from v0 to v${SETTINGS_SCHEMA_VERSION}`,
    );
  });

  it('refuses a newer file with a way to load anyway, and shows the warning then', async () => {
    const r = await rig();
    mountFile(r);
    await pick(
      fileText({
        schemaVersion: SETTINGS_SCHEMA_VERSION + 1,
        entries: [entry('dark'), { id: 'future.x', level: 'app', scope: {}, value: 1 }],
      }),
    );
    expect(q('sf-refused')?.textContent).toMatch(/newer version/);
    expect(q('sf-apply')).toBeNull();
    expect(r.settings.get('core.theme')).toBe('system');
    expect(q('sf-load-anyway')?.textContent).toBe('Load anyway, at my own risk');
    await click(q('sf-load-anyway'));
    expect(q('sf-refused')).toBeNull();
    const kinds = qa('sf-notices').flatMap((u) =>
      [...u.querySelectorAll('li')].map((li) => li.dataset.kind),
    );
    expect(kinds).toEqual(['newer', 'unknown-settings']);
    await click(q('sf-apply'));
    expect(r.settings.entries()).toEqual([entry('dark')]);
  });

  it('shows an error for files that are not settings files and changes nothing', async () => {
    const r = await rig();
    mountFile(r);
    await pick('not json');
    expect(q('sf-error')?.textContent).toMatch(/not a Music Training settings file/);
    await pick(
      JSON.stringify({
        app: 'mustrain-settings',
        format: 99,
        schemaVersion: 1,
        entries: [],
        presets: [],
      }),
    );
    expect(q('sf-error')?.textContent).toMatch(/newer version of the app/);
    expect(q('sf-apply')).toBeNull();
    expect(r.history.list()).toEqual([]);
  });

  it('opens the history manager', async () => {
    const r = await rig();
    const onHistory = vi.fn();
    mountFile(r, { onHistory });
    await click(q('sf-history'));
    expect(onHistory).toHaveBeenCalled();
  });
});

describe('HistoryManager', () => {
  async function filled() {
    const r = await rig();
    await r.history.keep(
      r.history.prepare({
        schemaVersion: SETTINGS_SCHEMA_VERSION,
        entries: [entry('dark')],
        presets: [],
      }),
      { name: 'Dark', comment: 'night' },
    );
    return r;
  }

  it('lists named entries and safety snapshots with date, versions and counts; says it is not data', async () => {
    const r = await filled();
    mountManager(r);
    expect(q('hm-scope')?.textContent).toMatch(/not counted in the data storage/);
    const named = q('hm-named');
    expect(named?.textContent).toContain('Dark');
    expect(named?.textContent).toContain('night');
    expect(named?.textContent).toContain(`settings v${SETTINGS_SCHEMA_VERSION}`);
    expect(q('hm-safety')?.textContent).toContain("Before 'Keep in history'");
    expect(qa('hm-item')).toHaveLength(2);
  });

  it('shows empty lists', async () => {
    mountManager(await rig());
    expect(q('hm-named-empty')).not.toBeNull();
    expect(q('hm-safety-empty')).not.toBeNull();
  });

  it('goes back to an entry after a safety snapshot', async () => {
    const r = await filled();
    await r.settings.set('core.theme', 'app', 'system');
    mountManager(r);
    const item = qa('hm-item').find((i) => i.dataset.kind === 'named');
    await click(item?.querySelector('[data-testid="hm-back"]'));
    expect(r.settings.get('core.theme')).toBe('dark');
    expect(q('hm-went')).not.toBeNull();
    expect(r.history.list()[0]).toMatchObject({ kind: 'safety', reason: 'goBack' });
    expect(qa('hm-item')).toHaveLength(3);
  });

  it('edits name and comment', async () => {
    const r = await filled();
    mountManager(r);
    const item = () => qa('hm-item').find((i) => i.dataset.kind === 'named');
    await click(item()?.querySelector('[data-testid="hm-edit"]'));
    await type(q('hm-edit-name'), 'Night mode');
    await type(q('hm-edit-comment'), '');
    await click(q('hm-edit-save'));
    expect(item()?.textContent).toContain('Night mode');
    expect(item()?.querySelector('[data-testid="hm-comment"]')).toBeNull();
    expect(r.history.list().find((i) => i.kind === 'named')?.name).toBe('Night mode');
  });

  it('deletes only after a confirmation, entries and safety snapshots alike', async () => {
    const r = await filled();
    mountManager(r);
    const items = () => qa('hm-item');
    await click(items()[0]?.querySelector('[data-testid="hm-delete"]'));
    expect(items()).toHaveLength(2);
    await click(q('hm-delete-cancel'));
    expect(r.history.list()).toHaveLength(2);
    for (let i = 0; i < 2; i++) {
      await click(items()[0]?.querySelector('[data-testid="hm-delete"]'));
      await click(q('hm-delete-confirm'));
    }
    expect(r.history.list()).toEqual([]);
    expect(q('hm-named-empty')).not.toBeNull();
    // Deleting history never changes the current settings.
    expect(r.settings.get('core.theme')).toBe('dark');
  });

  it('offers going back anyway for an entry made by a newer version', async () => {
    const r = await rig();
    const storage = createStubStorage();
    await storage.put('history', {
      id: 'future',
      kind: 'named',
      name: 'Future',
      createdAt: 1,
      schemaVersion: SETTINGS_SCHEMA_VERSION + 1,
      appVersion: '9.9.9',
      entries: [entry('dark')],
      presets: [],
    } as never);
    const settings = await openSettings(storage);
    settings.register(theme);
    const presets = await openPresets(storage, settings);
    const history = await openHistory(storage, settings, presets);
    mountManager({ ...r, settings, presets, history });
    await click(q('hm-back'));
    expect(q('hm-newer')).not.toBeNull();
    expect(settings.get('core.theme')).toBe('system');
    await click(q('hm-back-anyway'));
    expect(settings.get('core.theme')).toBe('dark');
    expect(q('hm-went-notices')?.textContent).toMatch(/newer version/);
  });
});
