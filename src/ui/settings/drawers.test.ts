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
const pickers = corePickers();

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

/** With every tool shown (All tools, SPEC §13 D31) or none. */
type View = 'all' | 'none';

function render(
  settings: SettingsApi,
  drawer: DrawerId,
  view: View = 'all',
  onDrawer: (id: DrawerId) => void = () => undefined,
) {
  close();
  app = mount(SettingsScreen, {
    target: document.body,
    props: {
      settings,
      tools: view === 'none' ? [] : registry.list(),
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

describe('drawer scope (SPEC §13 D31: one view, no selector)', () => {
  it('shows no scope selector in any drawer; app drawers say they apply to the whole app', () => {
    const settings = appSettings();
    for (const drawer of DRAWER_IDS) {
      render(settings, drawer);
      expect(document.querySelector('[data-testid="settings-scope"]'), drawer).toBeNull();
    }
    for (const drawer of ['language', 'storage', 'help'] as const) {
      render(settings, drawer);
      expect(document.querySelector('[data-testid="settings-app-wide"]')?.textContent).toBe(
        'Applies to the whole app',
      );
    }
  });

  it('writes through SettingsApi at the level and scope of the drawer', () => {
    const settings = appSettings();
    const set = vi.spyOn(settings, 'set');
    const write = (drawer: DrawerId, id: string, view: View = 'all') => {
      render(settings, drawer, view);
      const input = row(id)?.querySelector<HTMLInputElement>('input[type="number"]');
      if (!input) throw new Error(`no ${id} in ${drawer}`);
      input.value = String(Number(input.value) + 1);
      input.dispatchEvent(new Event('change', { bubbles: true }));
      flushSync();
      return set.mock.calls.at(-1)?.slice(1);
    };
    expect(write('metronome', 'metronome.tempo')).toEqual(['tool', 121, { tool: 'metronome' }]);
    expect(write('metronome', 'metronome.tempo', 'none')).toEqual(['app', 121, {}]);
    expect(write('music', 'core.music.a4')).toEqual(['app', 441, {}]);
    expect(write('drone', 'core.music.a4')).toEqual(['tool', 442, { tool: 'drone' }]);
  });

  it('Tuner and Drone show A4, transposition and note naming as their own values', () => {
    const settings = appSettings();
    const shared = () => rows().filter((id) => id.startsWith('core.music.'));
    for (const drawer of ['tuner', 'drone'] as const) {
      const onDrawer = vi.fn();
      render(settings, drawer, 'all', onDrawer);
      expect(shared(), drawer).toEqual(MUSIC);
      (
        document.querySelector('[data-testid="settings-only-here-music"] button') as HTMLElement
      ).click();
      expect(onDrawer).toHaveBeenCalledWith('music');
      // Without tools, writing them would change every tool: a link instead.
      render(settings, drawer, 'none');
      expect(shared(), drawer).toEqual([]);
      expect(document.querySelector('[data-testid="settings-link-music"]')).not.toBeNull();
    }
    render(settings, 'metronome');
    expect(shared()).toEqual([]);
  });

  it('tools with hands-free actions show one row that opens the three switches at tool level', () => {
    const withActions = registry
      .list()
      .filter((tool) => (tool.actions ?? []).length > 0)
      .map((tool) => tool.id);
    expect([...HANDSFREE_TOOLS]).toEqual(withActions);
    const settings = appSettings();
    for (const tool of toolIds) {
      render(settings, tool as DrawerId);
      // One row, the switches only behind its button (T42).
      const hasRow = document.querySelector('[data-testid="handsfree-row-open"]') !== null;
      expect(hasRow, `${tool} row`).toBe(withActions.includes(tool));
      openHandsFreeRow();
      const scope = JSON.stringify({ tool });
      const found = slots().filter((s) => s.startsWith('core.handsfree.'));
      expect(found, tool).toEqual(
        withActions.includes(tool) ? HANDSFREE.map((id) => `${id}@tool:${scope}`) : [],
      );
    }
  });

  it('the Hands-free row says "Same as everywhere" until a tool-level value exists (T42)', async () => {
    const settings = appSettings();
    const status = () =>
      document.querySelector<HTMLElement>('[data-testid="handsfree-row-status"]')?.textContent;
    // A memory's value is not the tool's own value.
    await settings.set('core.handsfree.keyboard', 'tool', false, {
      preset: 'x',
      tool: 'metronome',
    });
    render(settings, 'metronome');
    expect(status()).toBe('Same as everywhere');
    openHandsFreeRow();
    const box = row('core.handsfree.keyboard')?.querySelector<HTMLInputElement>('input');
    expect(box).toBeTruthy();
    if (!box) return;
    box.click();
    flushSync();
    expect(settings.entries({ id: 'core.handsfree.keyboard' })).toContainEqual({
      id: 'core.handsfree.keyboard',
      level: 'tool',
      scope: { tool: 'metronome' },
      value: false,
    });
    expect(status()).toBe('Set for this tool');
  });

  it('the sleep row is app-wide in Display', () => {
    const settings = appSettings();
    render(settings, 'display');
    expect(slots()).toEqual([
      'core.theme@app:{}',
      'core.textSize@app:{}',
      'core.wakeLock.timeoutMinutes@app:{}',
    ]);
    const note = row('core.wakeLock.timeoutMinutes')?.querySelector(
      '[data-testid="setting-app-wide"]',
    );
    expect(note?.textContent).toBe('Applies to the whole app');
    expect(row('core.theme')?.querySelector('[data-testid="setting-app-wide"]')).toBeNull();
  });
});

describe('every setting stays editable (SPEC §13 D25, D31)', () => {
  /**
   * Named exceptions: shared values not shown in a tool drawer because no code of that tool reads
   * them, with the drawer where they stay editable (at app level).
   */
  const EXCEPTIONS: [tool: string, ids: readonly string[], drawer: DrawerId][] = [
    ['metronome', MUSIC, 'music'],
  ];
  const isException = (tool: string | undefined, id: string) =>
    EXCEPTIONS.some(([t, ids]) => t === tool && ids.includes(id));

  /** Every slot some drawer can write. */
  function reachable(settings: SettingsApi): Set<string> {
    const found = new Set<string>();
    for (const drawer of DRAWER_IDS) {
      render(settings, drawer);
      openHandsFreeRow();
      for (const s of slots()) found.add(s);
    }
    close();
    return found;
  }

  const targets: [string, SettingsTarget][] = [
    ['whole app', { kind: 'app' }],
    ...toolIds.map((tool): [string, SettingsTarget] => [
      `${tool} in All tools`,
      { kind: 'tool', tool },
    ]),
  ];

  const settings = appSettings();
  const found = reachable(settings);

  it.each(targets)('%s', (_name, target) => {
    const missing: string[] = [];
    for (const def of defsForTarget(settings.listDefs(), target, toolIds, pickers)) {
      const tool = target.kind === 'tool' ? target.tool : undefined;
      if (isException(tool, def.id)) continue;
      // A tool's own setting is read only by that tool: its app-level value is not offered.
      const owner = def.id.split('.')[0] ?? '';
      if (target.kind === 'app' && toolIds.includes(owner)) continue;
      const slot = slotOf(target);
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
      expect(found.has(`${id}@${slotOf({ kind: 'tool', tool })}`), id).toBe(false);
      expect(SETTINGS_MAP[drawer]).toContain(id);
      expect(found.has(`${id}@${slotOf({ kind: 'app' })}`), id).toBe(true);
    }
  });
});
