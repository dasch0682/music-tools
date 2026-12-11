import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { createSettingsEngine, type SettingDef, type SettingsApi } from '../../core/settings';
import { enabledLanguagesSetting, language, languageSetupDone } from '../../core/i18n';
import { defaultPreset } from '../shell/settings';
import { corePickers } from './pickers';
import SettingsScreen from './SettingsScreen.svelte';

const a4: SettingDef<number> = {
  id: 'core.music.a4',
  type: 'number',
  default: 440,
  levels: ['app', 'preset', 'tool', 'piece'],
  labelKey: 'core.test.a4',
  min: 400,
  max: 480,
};
const naming: SettingDef<string> = {
  id: 'core.music.noteNaming',
  type: 'enum',
  default: 'system',
  levels: ['app', 'preset', 'tool'],
  labelKey: 'core.test.naming',
  options: [
    { value: 'system', labelKey: 'core.test.system' },
    { value: 'dark', labelKey: 'core.test.dark' },
  ],
};
const sound: SettingDef<boolean> = {
  id: 'tuner.feature.note',
  type: 'boolean',
  default: true,
  levels: ['app', 'preset', 'tool'],
  labelKey: 'tuner.test.sound',
};
const tempo: SettingDef<number> = { ...a4, id: 'metronome.tempo', labelKey: 'metronome.t' };
const secret: SettingDef<boolean> = { ...sound, id: 'core.music.temperament', hidden: true };

const tools = [
  { id: 'tuner', nameKey: 'tuner.name' },
  { id: 'metronome', nameKey: 'metronome.name' },
];

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

function setup() {
  const s = createSettingsEngine();
  for (const d of [a4, naming, sound, tempo, secret]) s.register(d as SettingDef);
  return s;
}

function render(settings: SettingsApi, extra: Record<string, unknown> = {}) {
  const target = document.createElement('div');
  document.body.append(target);
  const onClose = vi.fn();
  app = mount(SettingsScreen, {
    target,
    props: {
      settings,
      tools,
      t: createTranslate(() => 'en', allTables),
      onClose,
      drawer: 'music',
      onDrawer: () => {},
      onBack: () => {},
      ...extra,
    },
  });
  flushSync();
  return { target, onClose };
}

const row = (el: Element, id: string) => el.querySelector<HTMLElement>(`[data-setting="${id}"]`);
const rows = (el: Element) =>
  [...el.querySelectorAll<HTMLElement>('[data-setting]')].map((r) => r.dataset.setting);
const markerOf = (el: Element, id: string) =>
  row(el, id)?.querySelector('[data-testid="setting-marker"]')?.textContent;
const sourceOf = (el: Element, id: string) =>
  row(el, id)?.querySelector('[data-testid="setting-source"]')?.textContent;
function change(input: HTMLInputElement | HTMLSelectElement | null | undefined, value: string) {
  if (!input) throw new Error('no input');
  if (input instanceof HTMLInputElement && input.type === 'checkbox')
    input.checked = value === 'on';
  else input.value = value;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}
function pick(target: Element, value: string) {
  click(target.querySelector(`[data-testid="scope-${value}"]`));
}
const choices = (el: Element) =>
  [...el.querySelectorAll<HTMLInputElement>('[data-testid="settings-scope"] input')].map((i) => [
    i.value,
    i.checked,
  ]);
const click = (el: Element | null | undefined) => {
  (el as HTMLElement | null)?.click();
  flushSync();
};

describe('detailed settings menu', () => {
  it('whole app: a drawer lists its visible settings with a control by type', () => {
    const { target } = render(setup());
    expect(rows(target)).toEqual(['core.music.a4', 'core.music.noteNaming']);
    expect(row(target, 'core.music.a4')?.querySelector('input[type="number"]')).not.toBeNull();
    expect(row(target, 'core.music.noteNaming')?.querySelector('select')).not.toBeNull();
    expect(sourceOf(target, 'core.music.a4')).toBeUndefined();
    expect(target.textContent).not.toContain('settings.');
  });

  it('a tool drawer separates the tool’s settings from its feature switches', () => {
    const { target } = render(setup(), { drawer: 'tuner' });
    const section = target.querySelector('[data-testid="drawer-features"]');
    expect(section?.querySelector('h3')?.textContent).toBe('Shown on screen');
    expect(section?.querySelector('input[type="checkbox"]')).not.toBeNull();
    expect(target.querySelector('[data-testid="drawer-own"]')).toBeNull();
  });

  it('a change writes the app level; reset clears it', async () => {
    const s = setup();
    const { target } = render(s);
    change(row(target, 'core.music.a4')?.querySelector('input'), '442');
    expect(s.get(a4)).toBe(442);
    expect(s.source(a4)).toBe('app');
    expect(markerOf(target, 'core.music.a4')).toBe('Changed here');
    change(row(target, 'core.music.noteNaming')?.querySelector('select'), '1');
    expect(s.get(naming)).toBe('dark');
    click(row(target, 'core.music.a4')?.querySelector('[data-testid="setting-reset"]'));
    expect(s.source(a4)).toBe('default');
    expect(markerOf(target, 'core.music.a4')).toBeUndefined();
    expect(sourceOf(target, 'core.music.a4')).toBeUndefined();
  });

  it('rejects a value outside the range', () => {
    const s = setup();
    const { target } = render(s);
    const input = row(target, 'core.music.a4')?.querySelector('input');
    change(input, '9999');
    expect(s.source(a4)).toBe('default');
    expect(input?.value).toBe('440');
    expect(row(target, 'core.music.a4')?.querySelector('[role="alert"]')?.textContent).toBe(
      'This value is not allowed.',
    );
  });

  it('"Set for all" at app clears preset and tool values but keeps pieces', async () => {
    const s = setup();
    await s.set(a4, 'app', 441);
    await s.set(a4, 'tool', 443, { preset: 'p1', tool: 'tuner' });
    await s.set(a4, 'preset', 442, { preset: 'p2' });
    await s.set(a4, 'piece', 444, { piece: 'pc' });
    const { target } = render(s);
    const button = row(target, 'core.music.a4')?.querySelector(
      '[data-testid="setting-set-for-all"]',
    );
    expect(button?.textContent).toBe('Use 441 Hz everywhere…');
    click(button);
    click(document.querySelector('[data-testid="confirm-ok"]'));
    expect(s.entries({ id: 'core.music.a4' }).map((e) => e.level)).toEqual(['app', 'piece']);
    expect(
      row(target, 'core.music.a4')?.querySelector('[data-testid="setting-set-for-all"]'),
    ).toBeNull();
  });

  it('per tool in a preset: the tool’s values write the preset’s tool slot', async () => {
    const s = setup();
    await s.set(a4, 'app', 441);
    const { target } = render(s, { preset: { id: 'p1', name: 'Guitar' }, drawer: 'tuner' });
    expect(choices(target)).toEqual([
      ['app', false],
      ['preset', true],
    ]);
    expect(rows(target)).toEqual(['core.music.a4', 'core.music.noteNaming', 'tuner.feature.note']);
    expect(sourceOf(target, 'core.music.a4')).toBe('Comes from Whole app');
    change(row(target, 'core.music.a4')?.querySelector('input'), '443');
    expect(s.entries({ level: 'tool' })[0]?.scope).toEqual({ preset: 'p1', tool: 'tuner' });
    expect(s.get(a4, { tool: 'tuner' })).toBe(441);
  });

  it('per tool in All tools: the tool’s own memory, no preset layer', () => {
    const s = setup();
    const { target } = render(s, { drawer: 'metronome' });
    expect(choices(target)).toEqual([
      ['app', false],
      ['all', true],
    ]);
    expect(rows(target)).toEqual(['metronome.tempo']);
    change(row(target, 'metronome.tempo')?.querySelector('input'), '450');
    expect(s.entries({ level: 'tool' })[0]?.scope).toEqual({ tool: 'metronome' });
    expect(target.textContent).toContain('All tools');
  });

  it('a tool drawer at Whole app writes the app level and links to the shared drawers', () => {
    const s = setup();
    const onDrawer = vi.fn();
    const { target } = render(s, { drawer: 'tuner', onDrawer });
    pick(target, 'app');
    expect(rows(target)).toEqual(['tuner.feature.note']);
    change(row(target, 'tuner.feature.note')?.querySelector('input'), 'off');
    expect(s.entries({ id: 'tuner.feature.note' })).toEqual([
      { id: 'tuner.feature.note', level: 'app', scope: {}, value: false },
    ]);
    click(target.querySelector('[data-testid="settings-link-music"]'));
    click(target.querySelector('[data-testid="settings-link-handsfree"]'));
    expect(onDrawer.mock.calls).toEqual([['music'], ['handsfree']]);
  });

  it('launch screen, or a tool not in the preset: Whole app only', () => {
    const { target } = render(setup(), { drawer: 'metronome', tools: [] });
    expect(choices(target)).toEqual([['app', true]]);
    if (app) unmount(app);
    app = undefined;
    const other = render(setup(), {
      drawer: 'metronome',
      tools: [tools[0]],
      preset: { id: 'p1', name: 'Guitar' },
    });
    expect(choices(other.target)).toEqual([['app', true]]);
  });

  it('preset scope: offered only in a preset, the default there, writes the preset level', () => {
    const s = setup();
    const { target } = render(s, { preset: { id: 'p1', name: 'Guitar' } });
    expect(choices(target)).toEqual([
      ['app', false],
      ['preset', true],
    ]);
    expect(target.textContent).toContain('Preset Guitar');
    change(row(target, 'core.music.a4')?.querySelector('input'), '445');
    expect([s.get(a4, { preset: 'p1', tool: 'drone' }), s.source(a4, { preset: 'p1' })]).toEqual([
      445,
      'preset',
    ]);
  });

  it('the selector is a named radiogroup', () => {
    const { target } = render(setup(), { preset: { id: 'p1', name: 'Guitar' } });
    const group = target.querySelector('[role="radiogroup"]');
    const name = target.querySelector(`#${group?.getAttribute('aria-labelledby') ?? 'none'}`);
    expect(name?.textContent).toBe('Change the values of');
    expect(group?.querySelectorAll('input[type="radio"]')).toHaveLength(2);
  });

  it('follows changes made elsewhere', async () => {
    const s = setup();
    const { target } = render(s);
    await s.set(a4, 'app', 460);
    flushSync();
    expect(row(target, 'core.music.a4')?.querySelector('input')?.value).toBe('460');
  });

  it('reports a failed save', async () => {
    const s = createSettingsEngine({ persist: () => Promise.reject(new Error('quota')) });
    s.register(a4);
    const { target } = render(s);
    change(row(target, 'core.music.a4')?.querySelector('input'), '441');
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
    expect(target.textContent).toContain('Could not save the change.');
  });

  it('closes with the button and with Escape', () => {
    const { target, onClose } = render(setup());
    click(target.querySelector('[data-testid="settings-close"]'));
    target
      .querySelector('[data-testid="settings-screen"]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('shows a note when there is nothing to set', () => {
    const { target } = render(createSettingsEngine());
    expect(target.textContent).toContain('No settings to show here yet.');
  });
});

describe('languages and default preset rows (SPEC §13 D6, D16)', () => {
  const presets = [
    { id: 'p1', name: 'Guitar' },
    { id: 'p2', name: 'Band' },
  ];
  async function core(enabled?: string[], current?: string) {
    const s = createSettingsEngine();
    for (const d of [language, enabledLanguagesSetting, languageSetupDone, defaultPreset]) {
      s.register(d as SettingDef);
    }
    if (current) await s.set(language, 'app', current);
    if (enabled) await s.set(enabledLanguagesSetting, 'app', enabled);
    const set = vi.spyOn(s, 'set');
    const tr = createTranslate(() => 'en', allTables);
    const { target } = render(s, {
      drawer: 'language',
      pickers: corePickers({ presets, t: tr }),
    });
    return { s, set, target };
  }
  const langRow = (target: Element) => row(target, 'core.language.enabled');
  const boxes = (target: Element) => [
    ...(langRow(target)?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? []),
  ];
  const radios = (target: Element) => [
    ...(langRow(target)?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? []),
  ];

  it('one languages row with a default marker, and the default preset; setup flag hidden', async () => {
    const { target } = await core(['en', 'fr']);
    expect(rows(target)).toEqual(['core.language.enabled', 'core.defaultPreset']);
    expect(boxes(target).map((b) => [b.value, b.checked, b.disabled])).toEqual([
      ['en', true, true],
      ['es', false, false],
      ['fr', true, false],
    ]);
    expect(radios(target).map((r) => [r.value, r.checked])).toEqual([
      ['en', true],
      ['es', false],
      ['fr', false],
    ]);
    expect(radios(target)[2]?.getAttribute('aria-label')).toBe('Default: Français');
    expect(langRow(target)?.textContent).toContain('Español');
    const presetNames = [
      ...(row(target, 'core.defaultPreset')?.querySelectorAll('option') ?? []),
    ].map((o) => o.textContent);
    expect(presetNames).toEqual(['None (show the launch screen)', 'Guitar', 'Band']);
    expect(row(target, 'core.language.setupDone')).toBeNull();
  });

  it('ticking adds at the end and unticking removes, through SettingsApi', async () => {
    const { s, set, target } = await core(['fr', 'en'], 'en');
    change(boxes(target)[1], 'on');
    expect(set).toHaveBeenLastCalledWith(enabledLanguagesSetting, 'app', ['fr', 'en', 'es'], {});
    change(boxes(target)[2], 'off');
    expect(s.get(enabledLanguagesSetting)).toEqual(['en', 'es']);
  });

  it('the default cannot be unticked, so the list is never empty', async () => {
    const { s, target } = await core(['en']);
    const en = boxes(target)[0];
    expect(en?.disabled).toBe(true);
    change(en, 'off');
    expect(s.get(enabledLanguagesSetting)).toEqual(['en']);
  });

  it('marking another language moves the default and keeps the others', async () => {
    const { s, set, target } = await core(['en', 'es']);
    change(radios(target)[1], 'on');
    expect(set).toHaveBeenLastCalledWith(language, 'app', 'es', {});
    expect(s.get(language)).toBe('es');
    expect(s.get(enabledLanguagesSetting)).toEqual(['en', 'es']);
    expect(boxes(target)[0]?.disabled).toBe(false);
    expect(boxes(target)[1]?.disabled).toBe(true);
  });

  it('marking a language that is not enabled enables it too', async () => {
    const { s, target } = await core(['en']);
    change(radios(target)[2], 'on');
    expect(s.get(enabledLanguagesSetting)).toEqual(['en', 'fr']);
    expect(s.get(language)).toBe('fr');
  });

  it('default preset: pick a preset by name, then none', async () => {
    const { s, set, target } = await core();
    const select = row(target, 'core.defaultPreset')?.querySelector('select');
    change(select, 'p2');
    expect(s.get(defaultPreset)).toBe('p2');
    change(select, '');
    expect(set).toHaveBeenLastCalledWith(defaultPreset, 'app', '', {});
    expect(s.get(defaultPreset)).toBe('');
  });

  it('a default preset that no longer exists shows as none', async () => {
    const s = createSettingsEngine();
    s.register(defaultPreset as SettingDef);
    await s.set(defaultPreset, 'app', 'deleted');
    const tr = createTranslate(() => 'en', allTables);
    const { target } = render(s, {
      drawer: 'language',
      pickers: corePickers({ presets, t: tr }),
    });
    expect(row(target, 'core.defaultPreset')?.querySelector('select')?.value).toBe('');
  });

  it('language rows are app-wide only: no scope selector', () => {
    const s = createSettingsEngine();
    for (const d of [language, enabledLanguagesSetting, defaultPreset]) {
      s.register(d as SettingDef);
    }
    const tr = createTranslate(() => 'en', allTables);
    const { target } = render(s, {
      drawer: 'language',
      pickers: corePickers({ presets, t: tr }),
      preset: { id: 'p1', name: 'Guitar' },
    });
    expect(target.querySelector('[data-testid="settings-scope"]')).toBeNull();
    expect(target.querySelector('[data-testid="settings-app-wide"]')?.textContent).toBe(
      'Applies to the whole app',
    );
    expect(rows(target)).toEqual(['core.language.enabled', 'core.defaultPreset']);
  });
});

describe('settings home (SPEC §13 D23)', () => {
  const names = (el: Element) =>
    [...el.querySelectorAll<HTMLElement>('[data-drawer] .name')].map((n) => n.textContent);

  it('lists three groups and every drawer, whatever the view', () => {
    const { target } = render(setup(), { drawer: undefined, tools: [] });
    expect([...target.querySelectorAll('h3')].map((h) => h.textContent)).toEqual([
      'Tools',
      'Common settings',
      'Application',
    ]);
    expect(names(target)).toEqual([
      'Tuner',
      'Metronome',
      'Drone',
      'Recorder',
      'Looper',
      'Notes and tuning',
      'Hands-free',
      'Display',
      'Language and startup',
      'Storage and backup',
      'Help and feedback',
    ]);
    expect(target.querySelector('[data-testid="settings-scope"]')).toBeNull();
  });

  it('a row opens its drawer', () => {
    const onDrawer = vi.fn();
    const { target } = render(setup(), { drawer: undefined, onDrawer });
    click(target.querySelector('[data-drawer="music"]'));
    expect(onDrawer).toHaveBeenCalledWith('music');
  });

  it('a drawer has a heading, a back button, and Escape still closes', () => {
    const onBack = vi.fn();
    const { target, onClose } = render(setup(), { onBack });
    expect(target.querySelector('h2')?.textContent).toBe('Notes and tuning');
    const back = target.querySelector('[data-testid="settings-back"]');
    expect(back?.textContent).toBe('‹ Settings');
    click(back);
    expect(onBack).toHaveBeenCalledOnce();
    target
      .querySelector('h2')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('summaries follow changes', async () => {
    const s = setup();
    const { target } = render(s, { drawer: undefined });
    const summary = () => target.querySelector('[data-drawer="music"] .summary')?.textContent;
    expect(summary()).toContain('A4 440 Hz');
    await s.set(a4, 'app', 442);
    flushSync();
    expect(summary()).toContain('A4 442 Hz');
  });
});

describe('number settings with a 0–100 range (T41)', () => {
  const sensitivity: SettingDef<number> = {
    id: 'tuner.sensitivity',
    type: 'number',
    default: 50,
    levels: ['app', 'preset', 'tool'],
    labelKey: 'tuner.test.sensitivity',
    min: 0,
    max: 100,
    step: 1,
  };
  const slide = (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
  };

  it('shows a slider and a number field that stay in sync and store the value', () => {
    const s = setup();
    s.register(sensitivity as SettingDef);
    const { target } = render(s, { drawer: 'tuner' });
    const r = row(target, 'tuner.sensitivity');
    const range = r?.querySelector<HTMLInputElement>('input[type="range"]');
    const num = r?.querySelector<HTMLInputElement>('input[type="number"]');
    if (!range || !num) throw new Error('slider or number field missing');
    const label = r?.querySelector('label')?.textContent;
    expect(range.getAttribute('aria-label')).toBe(label);
    expect(range.min).toBe('0');
    expect(range.max).toBe('100');
    expect(range.step).toBe('1');

    slide(range, '70');
    expect(s.get(sensitivity as SettingDef, { tool: 'tuner' })).toBe(70);
    expect(num.value).toBe('70');

    change(num, '30');
    expect(s.get(sensitivity as SettingDef, { tool: 'tuner' })).toBe(30);
    expect(range.value).toBe('30');
  });

  it('refuses a number outside 0–100 as before and keeps the stored value', () => {
    const s = setup();
    s.register(sensitivity as SettingDef);
    const { target } = render(s, { drawer: 'tuner' });
    const r = row(target, 'tuner.sensitivity');
    const num = r?.querySelector<HTMLInputElement>('input[type="number"]');
    if (!num) throw new Error('number field missing');
    change(num, '150');
    expect(s.get(sensitivity as SettingDef, { tool: 'tuner' })).toBe(50);
    expect(num.value).toBe('50');
    expect(r?.querySelector('[role="alert"]')).not.toBeNull();
  });
});
