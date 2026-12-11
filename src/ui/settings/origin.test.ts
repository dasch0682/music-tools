import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { createSettingsEngine, type SettingDef, type SettingsApi } from '../../core/settings';
import SettingsScreen from './SettingsScreen.svelte';

/** Where a row's value comes from and what its actions do (T39, SPEC §5, §13 D3, D21, D23, D26). */
const a4: SettingDef<number> = {
  id: 'core.music.a4',
  type: 'number',
  default: 440,
  levels: ['app', 'preset', 'tool', 'piece'],
  labelKey: 'core.test.a4',
  min: 400,
  max: 480,
};
const tools = [
  { id: 'tuner', nameKey: 'tuner.name' },
  { id: 'metronome', nameKey: 'metronome.name' },
];
const presets = [
  { id: 'p1', name: 'Guitar' },
  { id: 'p2', name: 'Violin' },
];

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

function setup() {
  const s = createSettingsEngine();
  s.register(a4 as SettingDef);
  return s;
}

function render(
  settings: SettingsApi,
  extra: Record<string, unknown> = {},
  lang: 'en' | 'es' | 'fr' = 'en',
) {
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(SettingsScreen, {
    target,
    props: {
      settings,
      tools,
      presets,
      t: createTranslate(() => lang, allTables),
      onClose: () => {},
      drawer: 'music',
      onDrawer: () => {},
      onBack: () => {},
      ...extra,
    },
  });
  flushSync();
  return target;
}

const row = (el: Element) => el.querySelector<HTMLElement>('[data-setting="core.music.a4"]');
const q = (el: Element, id: string) => row(el)?.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = (el: Element | null | undefined) => {
  (el as HTMLElement | null)?.click();
  flushSync();
};
const dialog = () => document.querySelector('[data-testid="settings-confirm"]');
const guitar = { id: 'p1', name: 'Guitar' };

describe('row state from the cascade', () => {
  it('own value: "Changed here" and the fallback line; other level: "Comes from"; default: nothing', async () => {
    const s = setup();
    const target = render(s);
    expect(q(target, 'setting-marker')).toBeNull();
    expect(q(target, 'setting-source')).toBeNull();
    expect(q(target, 'setting-fallback')).toBeNull();

    await s.set(a4, 'app', 450);
    flushSync();
    expect(q(target, 'setting-marker')?.textContent).toBe('Changed here');
    expect(q(target, 'setting-fallback')?.textContent).toBe(
      'Own value for the whole app. Otherwise: 440 Hz (original value).',
    );

    await s.set(a4, 'preset', 445, { preset: 'p1' });
    if (app) unmount(app);
    document.body.innerHTML = '';
    const preset = render(s, { preset: guitar });
    expect(q(preset, 'setting-marker')?.textContent).toBe('Changed here');
    expect(q(preset, 'setting-fallback')?.textContent).toBe(
      'Own value in preset Guitar. Otherwise: 450 Hz (whole app).',
    );
    await s.clear(a4, 'preset', { preset: 'p1' });
    flushSync();
    // Choose the whole app scope again: the preset scope has no own value now.
    expect(q(preset, 'setting-marker')).toBeNull();
    expect(q(preset, 'setting-source')?.textContent).toBe('Comes from Whole app');
  });
});

describe('"Revert to"', () => {
  it('shows the value and source after clearing and clears only this scope', async () => {
    const s = setup();
    await s.set(a4, 'app', 450);
    await s.set(a4, 'preset', 445, { preset: 'p1' });
    await s.set(a4, 'tool', 460, { preset: 'p1', tool: 'tuner' });
    const target = render(s, { preset: guitar, drawer: 'tuner' });
    const revert = q(target, 'setting-reset');
    expect(revert?.textContent).toBe('Revert to 445 Hz (preset Guitar)');
    click(revert);
    expect(s.entries({ id: a4.id }).map((e) => e.level)).toEqual(['app', 'preset']);
  });

  it('falls back to the original value when nothing else is set', async () => {
    const s = setup();
    await s.set(a4, 'app', 450);
    const target = render(s);
    expect(q(target, 'setting-reset')?.textContent).toBe('Revert to 440 Hz (original value)');
  });
});

describe('"Use everywhere"', () => {
  async function filled() {
    const s = setup();
    await s.set(a4, 'app', 441);
    await s.set(a4, 'preset', 442, { preset: 'p1' });
    await s.set(a4, 'tool', 443, { preset: 'p2', tool: 'tuner' });
    await s.set(a4, 'tool', 444, { tool: 'tuner' });
    await s.set(a4, 'piece', 449, { piece: 'pc' });
    return s;
  }

  it('asks first; confirming writes the app level, clears presets and tools, keeps pieces', async () => {
    const s = await filled();
    const target = render(s, { preset: guitar });
    // Preset scope is own (442): the app value 441 is the one used elsewhere.
    click(q(target, 'setting-set-for-all'));
    expect(dialog()).not.toBeNull();
    expect(s.entries({ id: a4.id }).length).toBe(5);
    click(document.querySelector('[data-testid="confirm-ok"]'));
    expect(dialog()).toBeNull();
    expect(s.entries({ id: a4.id }).map((e) => [e.level, e.value])).toEqual([
      ['app', 442],
      ['piece', 449],
    ]);
  });

  it('cancel changes nothing', async () => {
    const s = await filled();
    const target = render(s, { preset: guitar });
    click(q(target, 'setting-set-for-all'));
    click(document.querySelector('[data-testid="confirm-cancel"]'));
    expect(dialog()).toBeNull();
    expect(s.entries({ id: a4.id }).length).toBe(5);
  });

  it('at Whole app it is offered only when lower levels hold own values', async () => {
    const s = setup();
    await s.set(a4, 'app', 441);
    const alone = render(s);
    expect(q(alone, 'setting-set-for-all')).toBeNull();
    if (app) unmount(app);
    document.body.innerHTML = '';
    await s.set(a4, 'preset', 442, { preset: 'p1' });
    const target = render(s);
    expect(q(target, 'setting-set-for-all')?.textContent).toBe('Use 441 Hz everywhere…');
  });

  it('the confirmation names the presets and All tools that lose their value (plural)', async () => {
    const texts = async (lang: 'en' | 'es' | 'fr', two: boolean, allTools: boolean) => {
      const s = setup();
      await s.set(a4, 'app', 441);
      await s.set(a4, 'preset', 442, { preset: 'p1' });
      if (two) await s.set(a4, 'tool', 443, { preset: 'p2', tool: 'tuner' });
      if (allTools) await s.set(a4, 'tool', 444, { tool: 'tuner' });
      const target = render(s, {}, lang);
      click(q(target, 'setting-set-for-all'));
      const text = dialog()?.textContent ?? '';
      if (app) unmount(app);
      app = undefined;
      document.body.innerHTML = '';
      return text;
    };
    expect(await texts('en', false, false)).toContain(
      'Use 441 Hz everywhere? The own value of 1 preset (Guitar) will be replaced.',
    );
    expect(await texts('en', true, false)).toContain(
      'The own value of 2 presets (Guitar, Violin) will be replaced.',
    );
    expect(await texts('en', true, true)).toContain('2 presets (Guitar, Violin) and of All tools');
    expect(await texts('fr', false, false)).toContain('de 1 préréglage (Guitar)');
    expect(await texts('fr', true, false)).toContain('de 2 préréglages (Guitar, Violin)');
    expect(await texts('es', false, false)).toContain('de 1 ajuste guardado (Guitar)');
    expect(await texts('es', true, false)).toContain('de 2 ajustes guardados (Guitar, Violin)');
  });

  it('keyboard: focus moves in, Escape cancels, focus returns to the action button', async () => {
    const s = await filled();
    const onClose = vi.fn();
    const target = render(s, { preset: guitar, onClose });
    const button = q(target, 'setting-set-for-all');
    button?.focus();
    click(button);
    expect(dialog()?.contains(document.activeElement)).toBe(true);
    dialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();
    await new Promise((r) => setTimeout(r, 0));
    expect(dialog()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(q(target, 'setting-set-for-all'));
  });
});

describe('a tool with its own value, seen from Notes and tuning', () => {
  it('at Preset X, a Tuner A4 says so and links to the Tuner drawer', async () => {
    const s = setup();
    await s.set(a4, 'tool', 443, { preset: 'p1', tool: 'tuner' });
    await s.set(a4, 'tool', 444, { preset: 'p2', tool: 'metronome' });
    const onDrawer = vi.fn();
    const target = render(s, { preset: guitar, onDrawer });
    const lines = [...target.querySelectorAll('[data-testid="setting-tool-own"]')];
    expect(lines.map((l) => l.querySelector('span')?.textContent)).toEqual([
      'The Tuner has its own value',
    ]);
    click(target.querySelector('[data-testid="setting-tool-link-tuner"]'));
    expect(onDrawer).toHaveBeenCalledWith('tuner');
  });

  it('in French', async () => {
    const s = setup();
    await s.set(a4, 'tool', 443, { preset: 'p1', tool: 'tuner' });
    const target = render(s, { preset: guitar }, 'fr');
    expect(target.querySelector('[data-testid="setting-tool-own"] span')?.textContent).toBe(
      'L’Accordeur a sa propre valeur',
    );
  });
});

describe('wording of src/ui/settings', () => {
  it('has none of the old strings in EN, ES or FR', () => {
    const forbidden = [
      /Set for all/i,
      /Appliquer à tout/i,
      /Défini ici/i,
      /Valeur par défaut/i,
      /commune à tous les outils/i,
    ];
    const dir = join(import.meta.dirname, 'i18n');
    for (const file of readdirSync(dir)) {
      const text = readFileSync(join(dir, file), 'utf8');
      for (const re of forbidden) expect(text, `${file} ${re}`).not.toMatch(re);
    }
  });
});
