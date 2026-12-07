import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { createSettingsEngine, type SettingDef, type SettingsApi } from '../../core/settings';
import { enabledLanguagesSetting, language, languageSetupDone } from '../../core/i18n';
import { defaultPreset } from '../shell/settings';
import { corePickers } from './pickers';
import SettingsScreen from './SettingsScreen.svelte';

const a4: SettingDef<number> = {
  id: 'core.a4',
  type: 'number',
  default: 440,
  levels: ['app', 'preset', 'tool', 'piece'],
  labelKey: 'core.test.a4',
  min: 400,
  max: 480,
};
const theme: SettingDef<string> = {
  id: 'core.theme',
  type: 'enum',
  default: 'system',
  levels: ['app', 'preset', 'tool'],
  labelKey: 'core.test.theme',
  options: [
    { value: 'system', labelKey: 'core.test.system' },
    { value: 'dark', labelKey: 'core.test.dark' },
  ],
};
const sound: SettingDef<boolean> = {
  id: 'tuner.sound',
  type: 'boolean',
  default: true,
  levels: ['app', 'preset', 'tool'],
  labelKey: 'tuner.test.sound',
};
const tempo: SettingDef<number> = { ...a4, id: 'metronome.tempo', labelKey: 'metronome.t' };
const secret: SettingDef<boolean> = { ...sound, id: 'core.secret', hidden: true };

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
  for (const d of [a4, theme, sound, tempo, secret]) s.register(d as SettingDef);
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
      toolIds: tools.map((x) => x.id),
      t: createTranslate(() => 'en', allTables),
      onClose,
      ...extra,
    },
  });
  flushSync();
  return { target, onClose };
}

const row = (el: Element, id: string) => el.querySelector<HTMLElement>(`[data-setting="${id}"]`);
const rows = (el: Element) =>
  [...el.querySelectorAll<HTMLElement>('[data-setting]')].map((r) => r.dataset.setting);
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
  change(target.querySelector<HTMLSelectElement>('[data-testid="settings-target"]'), value);
}
const click = (el: Element | null | undefined) => {
  (el as HTMLElement | null)?.click();
  flushSync();
};

describe('detailed settings menu', () => {
  it('whole app: lists every visible setting with a control by type', () => {
    const { target } = render(setup());
    expect(rows(target)).toEqual(['core.a4', 'core.theme', 'tuner.sound', 'metronome.tempo']);
    expect(row(target, 'core.a4')?.querySelector('input[type="number"]')).not.toBeNull();
    expect(row(target, 'core.theme')?.querySelector('select')).not.toBeNull();
    expect(row(target, 'tuner.sound')?.querySelector('input[type="checkbox"]')).not.toBeNull();
    expect(sourceOf(target, 'core.a4')).toBe('Default value');
    expect(target.textContent).not.toContain('settings.');
  });

  it('a change writes the app level; reset clears it', async () => {
    const s = setup();
    const { target } = render(s);
    change(row(target, 'core.a4')?.querySelector('input'), '442');
    expect(s.get(a4)).toBe(442);
    expect(s.source(a4)).toBe('app');
    expect(sourceOf(target, 'core.a4')).toBe('Set here');
    change(row(target, 'core.theme')?.querySelector('select'), '1');
    expect(s.get(theme)).toBe('dark');
    change(row(target, 'tuner.sound')?.querySelector('input'), 'off');
    expect(s.get(sound)).toBe(false);
    click(row(target, 'core.a4')?.querySelector('[data-testid="setting-reset"]'));
    expect(s.source(a4)).toBe('default');
    expect(sourceOf(target, 'core.a4')).toBe('Default value');
  });

  it('rejects a value outside the range', () => {
    const s = setup();
    const { target } = render(s);
    const input = row(target, 'core.a4')?.querySelector('input');
    change(input, '9999');
    expect(s.source(a4)).toBe('default');
    expect(input?.value).toBe('440');
    expect(row(target, 'core.a4')?.querySelector('[role="alert"]')?.textContent).toBe(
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
    const button = row(target, 'core.a4')?.querySelector('[data-testid="setting-set-for-all"]');
    expect(button?.textContent).toBe('Set for all (replaces 2 own values)');
    click(button);
    expect(s.entries({ id: 'core.a4' }).map((e) => e.level)).toEqual(['app', 'piece']);
    expect(row(target, 'core.a4')?.querySelector('[data-testid="setting-set-for-all"]')).toBeNull();
  });

  it('per tool in a preset: tool settings write the preset’s tool slot', async () => {
    const s = setup();
    await s.set(a4, 'app', 441);
    const { target } = render(s, { preset: { id: 'p1', name: 'Guitar' }, initialTool: 'tuner' });
    expect(rows(target)).toEqual(['core.a4', 'core.theme', 'tuner.sound']);
    expect(sourceOf(target, 'core.a4')).toBe('From the app settings');
    change(row(target, 'core.a4')?.querySelector('input'), '443');
    expect(s.entries({ level: 'tool' })[0]?.scope).toEqual({ preset: 'p1', tool: 'tuner' });
    expect(s.get(a4, { tool: 'tuner' })).toBe(441);
  });

  it('per tool in All tools: the tool’s own memory, no preset layer', () => {
    const s = setup();
    const { target } = render(s);
    pick(target, 'tool:metronome');
    expect(rows(target)).toEqual(['core.a4', 'core.theme', 'metronome.tempo']);
    change(row(target, 'metronome.tempo')?.querySelector('input'), '450');
    expect(s.entries({ level: 'tool' })[0]?.scope).toEqual({ tool: 'metronome' });
    const options = [
      ...target.querySelectorAll<HTMLOptionElement>('[data-testid="settings-target"] option'),
    ];
    expect(options.map((o) => o.value)).toEqual(['app', 'tool:tuner', 'tool:metronome']);
  });

  it('preset target: offered only in a preset, writes the preset level', () => {
    const s = setup();
    const { target } = render(s, { preset: { id: 'p1', name: 'Guitar' } });
    pick(target, 'preset');
    expect(target.textContent).toContain('This preset: Guitar');
    change(row(target, 'core.a4')?.querySelector('input'), '445');
    expect([s.get(a4, { preset: 'p1', tool: 'drone' }), s.source(a4, { preset: 'p1' })]).toEqual([
      445,
      'preset',
    ]);
  });

  it('follows changes made elsewhere', async () => {
    const s = setup();
    const { target } = render(s);
    await s.set(a4, 'app', 460);
    flushSync();
    expect(row(target, 'core.a4')?.querySelector('input')?.value).toBe('460');
  });

  it('reports a failed save', async () => {
    const s = createSettingsEngine({ persist: () => Promise.reject(new Error('quota')) });
    s.register(a4);
    const { target } = render(s);
    change(row(target, 'core.a4')?.querySelector('input'), '441');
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
    const { target } = render(s, { pickers: corePickers({ presets, t: tr }) });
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
    const { target } = render(s, { pickers: corePickers({ presets, t: tr }) });
    expect(row(target, 'core.defaultPreset')?.querySelector('select')?.value).toBe('');
  });

  it('language rows are app-wide only (not offered per tool)', () => {
    const s = createSettingsEngine();
    for (const d of [language, enabledLanguagesSetting, defaultPreset]) {
      s.register(d as SettingDef);
    }
    const tr = createTranslate(() => 'en', allTables);
    const { target } = render(s, {
      pickers: corePickers({ presets, t: tr }),
      initialTool: 'tuner',
    });
    expect(rows(target)).toEqual([]);
  });
});
