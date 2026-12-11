import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { allTables, createTranslate } from '../../core/i18n';
import { createSettingsEngine, type SettingDef, type SettingsApi } from '../../core/settings';
import { DRAWER_IDS, HANDSFREE_TOOLS, SETTINGS_MAP, type DrawerId } from './drawers';
import { corePickers } from './pickers';
import { defsForTarget, isListed, targetLevel, targetScope, type SettingsTarget } from './select';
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

/** The view the settings are opened from: preset X (holding every tool), All tools, launch. */
type View = 'preset' | 'all' | 'launch';
const PRESET_X = { id: 'x', name: 'X' };

function render(
  settings: SettingsApi,
  drawer: DrawerId,
  view: View = 'preset',
  onDrawer: (id: DrawerId) => void = () => undefined,
) {
  close();
  app = mount(SettingsScreen, {
    target: document.body,
    props: {
      settings,
      tools: view === 'launch' ? [] : registry.list(),
      preset: view === 'preset' ? PRESET_X : undefined,
      t,
      pickers,
      drawer,
      onClose: () => undefined,
      onDrawer,
      onBack: () => undefined,
    },
  });
  flushSync();
}

const rows = () =>
  [...document.querySelectorAll<HTMLElement>('[data-setting]')].map((r) => r.dataset.setting ?? '');
/** `<id>@<level>:<scope>`: where each shown row writes. */
const slots = () =>
  [...document.querySelectorAll<HTMLElement>('[data-setting]')].map(
    (r) => `${r.dataset.setting ?? ''}@${r.dataset.slot ?? ''}`,
  );
const slotOf = (target: SettingsTarget) =>
  `${targetLevel(target)}:${JSON.stringify(targetScope(target))}`;
const choices = () =>
  [...document.querySelectorAll<HTMLInputElement>('[data-testid="settings-scope"] input')].map(
    (i) => `${i.value}${i.checked ? '*' : ''}`,
  );
function pick(value: string) {
  const radio = document.querySelector<HTMLInputElement>(`[data-testid="scope-${value}"]`);
  if (!radio) return false;
  radio.click();
  flushSync();
  return true;
}
/** Opens the tool drawer's Hands-free row (T42): its three switches show only behind the button. */
function openHandsFreeRow() {
  document.querySelector<HTMLElement>('[data-testid="handsfree-row-open"]')?.click();
  flushSync();
}
const row = (id: string) => document.querySelector<HTMLElement>(`[data-setting="${id}"]`);
// Temperament has one option, so it is not listed (T40): it is not a row of any drawer.
const MUSIC = ['a4', 'transposition', 'noteNaming'].map((n) => `core.music.${n}`);
const HANDSFREE = ['keyboard', 'pedal', 'tapZone'].map((n) => `core.handsfree.${n}`);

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
});

describe('scope selector (SPEC §13 D25)', () => {
  it('tool drawer options: preset X, All tools, launch screen, tool not in preset X', () => {
    const settings = appSettings();
    render(settings, 'tuner', 'preset');
    expect(choices()).toEqual(['app', 'preset*']);
    expect(document.body.textContent).toContain('Preset X');
    render(settings, 'tuner', 'all');
    expect(choices()).toEqual(['app', 'all*']);
    render(settings, 'tuner', 'launch');
    expect(choices()).toEqual(['app*']);
    close();
    app = mount(SettingsScreen, {
      target: document.body,
      props: {
        settings,
        tools: registry.list().filter((tool) => tool.id !== 'tuner'),
        preset: PRESET_X,
        t,
        pickers,
        drawer: 'tuner',
        onClose: () => undefined,
        onDrawer: () => undefined,
        onBack: () => undefined,
      },
    });
    flushSync();
    expect(choices()).toEqual(['app*']);
  });

  it('common drawers: Whole app, plus Preset X when a preset is open; app drawers: none', () => {
    const settings = appSettings();
    for (const drawer of ['music', 'handsfree', 'display'] as const) {
      render(settings, drawer, 'preset');
      expect(choices(), drawer).toEqual(['app', 'preset*']);
      render(settings, drawer, 'all');
      expect(choices(), drawer).toEqual(['app*']);
    }
    for (const drawer of ['language', 'storage', 'help'] as const) {
      render(settings, drawer, 'preset');
      expect(choices(), drawer).toEqual([]);
      expect(document.querySelector('[data-testid="settings-app-wide"]')?.textContent).toBe(
        'Applies to the whole app',
      );
    }
  });

  it('writes through SettingsApi at the level and scope of the choice', () => {
    const settings = appSettings();
    const set = vi.spyOn(settings, 'set');
    const write = (drawer: DrawerId, view: View, choice: string, id: string) => {
      render(settings, drawer, view);
      pick(choice);
      const input = row(id)?.querySelector<HTMLInputElement>('input[type="number"]');
      if (!input) throw new Error(`no ${id} in ${drawer}`);
      input.value = String(Number(input.value) + 1);
      input.dispatchEvent(new Event('change', { bubbles: true }));
      flushSync();
      return set.mock.calls.at(-1)?.slice(1);
    };
    expect(write('metronome', 'preset', 'app', 'metronome.tempo')).toEqual(['app', 121, {}]);
    expect(write('metronome', 'preset', 'preset', 'metronome.tempo')).toEqual([
      'tool',
      122,
      { preset: 'x', tool: 'metronome' },
    ]);
    expect(write('metronome', 'all', 'all', 'metronome.tempo')).toEqual([
      'tool',
      122,
      { tool: 'metronome' },
    ]);
    expect(write('music', 'preset', 'preset', 'core.music.a4')).toEqual([
      'preset',
      441,
      { preset: 'x' },
    ]);
    expect(write('drone', 'preset', 'preset', 'core.music.a4')).toEqual([
      'tool',
      442,
      { preset: 'x', tool: 'drone' },
    ]);
  });

  it('Tuner and Drone show A4, transposition and note naming at Preset X and All tools only', () => {
    const settings = appSettings();
    const shared = () => rows().filter((id) => id.startsWith('core.music.'));
    for (const view of ['preset', 'all'] as const) {
      render(settings, 'tuner', view);
      expect(shared(), view).toEqual(MUSIC);
      render(settings, 'drone', view);
      expect(shared(), view).toEqual(MUSIC);
    }
    for (const drawer of ['tuner', 'drone'] as const) {
      const onDrawer = vi.fn();
      render(settings, drawer, 'preset', onDrawer);
      pick('app');
      expect(shared(), drawer).toEqual([]);
      (document.querySelector('[data-testid="settings-link-music"]') as HTMLElement).click();
      expect(onDrawer).toHaveBeenCalledWith('music');
    }
    for (const drawer of ['metronome', 'recorder', 'looper'] as const) {
      render(settings, drawer, 'preset');
      expect(shared(), drawer).toEqual([]);
      pick('app');
      expect(document.querySelector('[data-testid="settings-link-music"]'), drawer).toBeNull();
    }
  });

  it('tools with hands-free actions show one row that opens the three switches at tool level', () => {
    const withActions = registry
      .list()
      .filter((tool) => (tool.actions ?? []).length > 0)
      .map((tool) => tool.id);
    expect([...HANDSFREE_TOOLS]).toEqual(withActions);
    const settings = appSettings();
    for (const tool of toolIds) {
      for (const view of ['preset', 'all'] as const) {
        render(settings, tool as DrawerId, view);
        // One row, the switches only behind its button (T42).
        const hasRow = document.querySelector('[data-testid="handsfree-row-open"]') !== null;
        expect(hasRow, `${tool} ${view} row`).toBe(withActions.includes(tool));
        openHandsFreeRow();
        const scope = JSON.stringify(view === 'preset' ? { preset: 'x', tool } : { tool });
        const found = slots().filter((s) => s.startsWith('core.handsfree.'));
        expect(found, `${tool} ${view}`).toEqual(
          withActions.includes(tool) ? HANDSFREE.map((id) => `${id}@tool:${scope}`) : [],
        );
      }
      render(settings, tool as DrawerId, 'preset');
      pick('app');
      expect(rows().filter((id) => id.startsWith('core.handsfree.'))).toEqual([]);
      expect(document.querySelector('[data-testid="settings-link-handsfree"]') !== null).toBe(
        withActions.includes(tool),
      );
    }
  });

  it('the Hands-free row says "Same as everywhere" until a tool-level value exists (T42)', () => {
    const settings = appSettings();
    const status = () =>
      document.querySelector<HTMLElement>('[data-testid="handsfree-row-status"]')?.textContent;
    render(settings, 'metronome', 'preset');
    expect(status()).toBe('Same as everywhere');
    openHandsFreeRow();
    const box = row('core.handsfree.keyboard')?.querySelector<HTMLInputElement>('input');
    expect(box).toBeTruthy();
    if (!box) return;
    box.click();
    flushSync();
    expect(settings.entries({ id: 'core.handsfree.keyboard' })).toEqual([
      {
        id: 'core.handsfree.keyboard',
        level: 'tool',
        scope: { preset: 'x', tool: 'metronome' },
        value: false,
      },
    ]);
    expect(status()).toBe('Set for this tool');
    // The value of preset X's slot is not the value of the All tools slot.
    render(settings, 'metronome', 'all');
    expect(status()).toBe('Same as everywhere');
    // Not offered at Whole app, nor for a tool without actions.
    render(settings, 'metronome', 'preset');
    pick('app');
    expect(document.querySelector('[data-testid="drawer-handsfree"]')).toBeNull();
    render(settings, 'looper', 'preset');
    expect(document.querySelector('[data-testid="drawer-handsfree"]')).toBeNull();
  });

  it('the sleep row is app-wide in Display, whatever the scope', () => {
    const settings = appSettings();
    render(settings, 'display', 'preset');
    expect(slots()).toEqual([
      'core.theme@preset:{"preset":"x"}',
      'core.textSize@preset:{"preset":"x"}',
      'core.wakeLock.timeoutMinutes@app:{}',
    ]);
    const note = row('core.wakeLock.timeoutMinutes')?.querySelector(
      '[data-testid="setting-app-wide"]',
    );
    expect(note?.textContent).toBe('Applies to the whole app');
    expect(row('core.theme')?.querySelector('[data-testid="setting-app-wide"]')).toBeNull();
  });
});

describe('no capability of the old target select is lost (SPEC §13 D25)', () => {
  /**
   * Named exceptions: shared values not shown in a tool drawer because no code of that tool reads
   * them, with the drawer where they stay editable (at app and preset level).
   */
  const EXCEPTIONS: [tool: string, ids: readonly string[], drawer: DrawerId][] = [
    ['metronome', MUSIC, 'music'],
    ['recorder', MUSIC, 'music'],
    ['looper', MUSIC, 'music'],
    ['looper', HANDSFREE, 'handsfree'],
  ];
  const isException = (tool: string | undefined, id: string) =>
    EXCEPTIONS.some(([t, ids]) => t === tool && ids.includes(id));

  /** Every slot some drawer can write, in each view and each offered scope. */
  function reachable(settings: SettingsApi): Set<string> {
    const found = new Set<string>();
    for (const view of ['preset', 'all', 'launch'] as const) {
      for (const drawer of DRAWER_IDS) {
        render(settings, drawer, view);
        const offered = [
          ...document.querySelectorAll<HTMLInputElement>('[data-testid="settings-scope"] input'),
        ].map((i) => i.value);
        for (const value of offered.length > 0 ? offered : ['']) {
          if (value) pick(value);
          openHandsFreeRow();
          for (const s of slots()) found.add(s);
        }
      }
    }
    close();
    return found;
  }

  const targets: [string, SettingsTarget][] = [
    ['whole app', { kind: 'app' }],
    ['preset X', { kind: 'preset', preset: 'x' }],
    ...toolIds.flatMap((tool): [string, SettingsTarget][] => [
      [`${tool} in preset X`, { kind: 'tool', tool, preset: 'x' }],
      [`${tool} in All tools`, { kind: 'tool', tool }],
    ]),
  ];

  const settings = appSettings();
  const found = reachable(settings);

  it.each(targets)('%s', (_name, target) => {
    const missing: string[] = [];
    for (const def of defsForTarget(settings.listDefs(), target, toolIds, pickers)) {
      const tool = target.kind === 'tool' ? target.tool : undefined;
      if (isException(tool, def.id)) continue;
      const owner = def.id.split('.')[0] ?? '';
      // A tool's own setting is read only by that tool: the old "preset X" target's value is
      // now written in preset X's slot of that tool (same effect; old values: see below).
      const slot =
        target.kind === 'preset' && toolIds.includes(owner)
          ? slotOf({ kind: 'tool', tool: owner, preset: target.preset })
          : slotOf(target);
      if (!found.has(`${def.id}@${slot}`)) missing.push(`${def.id}@${slot}`);
    }
    expect(missing).toEqual([]);
  });

  it('temperament is hidden everywhere while it has one option, and listed with two (T40)', () => {
    expect(settings.getDef('core.music.temperament')?.options).toHaveLength(1);
    expect(isListed(settings.getDef('core.music.temperament') as SettingDef, pickers)).toBe(false);
    expect(SETTINGS_MAP.music).toContain('core.music.temperament');
    expect([...found].filter((s) => s.startsWith('core.music.temperament@'))).toEqual([]);
    const withTwo = {
      ...(settings.getDef('core.music.temperament') as SettingDef),
      options: [
        { value: 'equal', labelKey: 'core.music.temperament.equal' },
        { value: 'other', labelKey: 'core.music.temperament.equal' },
      ],
    };
    expect(isListed(withTwo, pickers)).toBe(true);
  });

  it.each(EXCEPTIONS)('exception: %s does not show %j; %s has them', (tool, ids, drawer) => {
    for (const id of ids) {
      for (const target of [
        { kind: 'tool', tool, preset: 'x' },
        { kind: 'tool', tool },
      ] as const) {
        expect(found.has(`${id}@${slotOf(target)}`), id).toBe(false);
      }
      expect(SETTINGS_MAP[drawer]).toContain(id);
      expect(found.has(`${id}@${slotOf({ kind: 'app' })}`), id).toBe(true);
      expect(found.has(`${id}@${slotOf({ kind: 'preset', preset: 'x' })}`), id).toBe(true);
    }
  });
});

describe('values stored at preset level by the old settings menu (SPEC §13 D25)', () => {
  async function fixture() {
    const settings = appSettings();
    await settings.set('metronome.tempo', 'preset', 96, { preset: 'x' });
    await settings.set('core.music.a4', 'preset', 445, { preset: 'x' });
    return settings;
  }
  const sourceOf = (id: string) =>
    row(id)?.querySelector('[data-testid="setting-source"]')?.textContent;
  const button = (id: string, testId: string) =>
    row(id)?.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  it('Metronome and Drone at Preset X show where the value comes from', async () => {
    const settings = await fixture();
    render(settings, 'metronome');
    expect(sourceOf('metronome.tempo')).toBe('From preset X');
    expect(row('metronome.tempo')?.querySelector('input')?.value).toBe('96');
    render(settings, 'drone');
    expect(sourceOf('core.music.a4')).toBe('From preset X');
    expect(button('core.music.a4', 'setting-clear-preset')?.textContent).toBe(
      'Clear the preset value',
    );
    expect(button('core.music.a4', 'setting-use-here')?.textContent).toBe('Use here');
  });

  it('"Clear the preset value" removes the preset-level entry', async () => {
    const settings = await fixture();
    const clear = vi.spyOn(settings, 'clear');
    render(settings, 'drone');
    button('core.music.a4', 'setting-clear-preset')?.click();
    flushSync();
    expect(clear).toHaveBeenCalledWith(expect.objectContaining({ id: 'core.music.a4' }), 'preset', {
      preset: 'x',
    });
    expect(settings.entries({ id: 'core.music.a4' })).toEqual([]);
    expect(sourceOf('core.music.a4')).toBeUndefined();
  });

  it('"Use here" writes the value at tool level', async () => {
    const settings = await fixture();
    render(settings, 'metronome');
    button('metronome.tempo', 'setting-use-here')?.click();
    flushSync();
    expect(settings.entries({ id: 'metronome.tempo', level: 'tool' })).toEqual([
      {
        id: 'metronome.tempo',
        level: 'tool',
        scope: { preset: 'x', tool: 'metronome' },
        value: 96,
      },
    ]);
    expect(
      document.querySelector('[data-setting="metronome.tempo"] [data-testid="setting-marker"]')
        ?.textContent,
    ).toBe('Changed here');
  });
});
