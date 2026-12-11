import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { allTables, createTranslate } from '../../core/i18n';
import { createSettingsEngine, type SettingDef, type SettingsApi } from '../../core/settings';
import { DRAWER_IDS, SETTINGS_MAP, type DrawerId } from './drawers';
import { corePickers } from './pickers';
import { defsForTarget, isListed, type SettingsTarget } from './select';
import SettingsScreen from './SettingsScreen.svelte';

const registry = createAppToolRegistry();
const toolIds = registry.list().map((tool) => tool.id);
const t = createTranslate(() => 'en', allTables);
const pickers = corePickers({ presets: [{ id: 'x', name: 'X' }], t });

function appSettings(): SettingsApi {
  const settings = createSettingsEngine();
  registerAppSettings(settings, registry);
  return settings;
}

/** Listed settings that no drawer has. */
const missing = (settings: SettingsApi) => {
  const mapped = new Set(Object.values(SETTINGS_MAP).flat());
  return settings
    .listDefs()
    .filter((d) => isListed(d, pickers) && !mapped.has(d.id))
    .map((d) => d.id);
};

let app: ReturnType<typeof mount> | undefined;
function close() {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
}
afterEach(close);

function render(settings: SettingsApi, drawer: DrawerId) {
  close();
  app = mount(SettingsScreen, {
    target: document.body,
    props: {
      settings,
      tools: registry.list(),
      toolIds,
      preset: { id: 'x', name: 'X' },
      t,
      pickers,
      drawer,
      onClose: () => undefined,
      onDrawer: () => undefined,
      onBack: () => undefined,
    },
  });
  flushSync();
}

const rows = () =>
  [...document.querySelectorAll<HTMLElement>('[data-setting]')].map((r) => r.dataset.setting ?? '');

function pick(value: string) {
  const select = document.querySelector<HTMLSelectElement>('[data-testid="settings-target"]');
  if (!select) return false;
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  return true;
}

describe('settings map (SPEC §13 D23)', () => {
  it('has every listed setting in a drawer, and no unknown id', () => {
    const settings = appSettings();
    expect(missing(settings)).toEqual([]);
    const unknown = Object.values(SETTINGS_MAP)
      .flat()
      .filter((id) => !settings.getDef(id));
    expect(unknown).toEqual([]);
  });

  it('puts every app-only setting in exactly one drawer', () => {
    const appOnly = appSettings()
      .listDefs()
      .filter((d) => isListed(d, pickers) && d.levels.join() === 'app');
    expect(appOnly.length).toBeGreaterThan(0);
    for (const def of appOnly) {
      const drawers = DRAWER_IDS.filter((id) => SETTINGS_MAP[id].includes(def.id));
      expect(drawers, def.id).toHaveLength(1);
    }
  });

  it('notices a newly registered setting without a drawer', () => {
    const settings = appSettings();
    const added: SettingDef<boolean> = {
      id: 'core.new.thing',
      type: 'boolean',
      default: false,
      levels: ['app'],
      labelKey: 'core.new.thing',
    };
    settings.register(added);
    expect(missing(settings)).toEqual(['core.new.thing']);
  });

  const targets: [string, string, SettingsTarget, boolean][] = [
    ['whole app', 'app', { kind: 'app' }, true],
    ['preset X', 'preset', { kind: 'preset', preset: 'x' }, true],
    ...toolIds.flatMap((tool): [string, string, SettingsTarget, boolean][] => [
      [`${tool} in preset X`, `tool:${tool}`, { kind: 'tool', tool, preset: 'x' }, true],
      [`${tool} in All tools`, `tool:${tool}`, { kind: 'tool', tool }, false],
    ]),
  ];

  it.each(targets)('loses no capability: %s', (_name, value, target, inPreset) => {
    const settings = appSettings();
    const found = new Set<string>();
    for (const drawer of DRAWER_IDS) {
      render(settings, drawer);
      if (!inPreset) {
        close();
        app = mount(SettingsScreen, {
          target: document.body,
          props: {
            settings,
            tools: registry.list(),
            toolIds,
            t,
            pickers,
            drawer,
            onClose: () => undefined,
            onDrawer: () => undefined,
            onBack: () => undefined,
          },
        });
        flushSync();
      }
      if (pick(value)) for (const id of rows()) found.add(id);
    }
    const expected = defsForTarget(settings.listDefs(), target, toolIds, pickers).map((d) => d.id);
    expect([...found].sort()).toEqual(expected.sort());
  });

  it('Notes and tuning lists the temperament; Tuner and Drone show no shared music rows', () => {
    const settings = appSettings();
    render(settings, 'music');
    expect(rows()).toContain('core.music.temperament');
    for (const drawer of ['tuner', 'drone'] as const) {
      render(settings, drawer);
      pick(`tool:${drawer}`);
      expect(rows().filter((id) => id.startsWith('core.'))).toEqual([]);
      expect(rows().length).toBeGreaterThan(0);
    }
  });

  it('writes at the level and scope of the target, as before', () => {
    const settings = appSettings();
    const check = (drawer: DrawerId, value: string, level: string, scope: object) => {
      render(settings, drawer);
      pick(value);
      const input = document.querySelector<HTMLInputElement>('[data-setting] input[type="number"]');
      if (!input) throw new Error(`no number field in ${drawer}`);
      const id = input.closest<HTMLElement>('[data-setting]')?.dataset.setting ?? '';
      input.value = input.min === '415' ? '442' : '3';
      if (id === 'metronome.tempo') input.value = '90';
      input.dispatchEvent(new Event('change', { bubbles: true }));
      flushSync();
      expect(settings.entries({ id }).find((e) => e.level === level)?.scope).toEqual(scope);
    };
    check('music', 'app', 'app', {});
    check('music', 'preset', 'preset', { preset: 'x' });
    check('metronome', 'tool:metronome', 'tool', { preset: 'x', tool: 'metronome' });
  });
});
