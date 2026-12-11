import { describe, expect, it } from 'vitest';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { allTables, createTranslate } from '../../core/i18n';
import { createSettingsEngine, type SettingDef } from '../../core/settings';
import { DRAWER_IDS, HANDSFREE_TOOLS, SETTINGS_MAP, TOOL_MUSIC, UNITS, HINTS } from './drawers';
import { isFeatureSetting } from './drawers';
import { corePickers } from './pickers';
import { isListed } from './select';

/** Labels, hints and units of the settings rows (T40). */
const LANGS = ['en', 'es', 'fr'] as const;
const registry = createAppToolRegistry();
const settings = createSettingsEngine();
registerAppSettings(settings, registry);
const tr = (l: (typeof LANGS)[number]) => createTranslate(() => l, allTables);
const pickers = corePickers({ presets: [{ id: 'x', name: 'X' }], t: tr('en') });
const listed = settings.listDefs().filter((d) => isListed(d, pickers));
const get = (id: string) => settings.getDef(id) as SettingDef;

/** Every row a drawer can show: its map, plus the shared values and switches a tool drawer adds. */
const drawerIds = (drawer: (typeof DRAWER_IDS)[number]) => [
  ...new Set([
    ...SETTINGS_MAP[drawer],
    ...(TOOL_MUSIC[drawer] ?? []),
    ...(HANDSFREE_TOOLS.includes(drawer) ? SETTINGS_MAP.handsfree : []),
  ]),
];

describe('labels (T40)', () => {
  it.each(LANGS)(
    'no two rows of a drawer share a label, and no switch is a value label: %s',
    (l) => {
      const t = tr(l);
      const text = (d: SettingDef) => t(d.labelKey);
      const valueLabels = new Set(listed.filter((d) => !isFeatureSetting(d.id)).map(text));
      for (const d of listed.filter((x) => isFeatureSetting(x.id))) {
        expect(valueLabels.has(text(d)), `${d.id} (${text(d)})`).toBe(false);
      }
      for (const drawer of DRAWER_IDS) {
        const labels = drawerIds(drawer)
          .map((id) => listed.find((d) => d.id === id))
          .filter((d): d is SettingDef => d !== undefined)
          .map(text);
        expect(new Set(labels).size, `${drawer}: ${labels.join(' | ')}`).toBe(labels.length);
      }
    },
  );

  it.each(LANGS)('no label of a listed setting has a unit in brackets: %s', (l) => {
    const unit = /\((?:Hz|BPM|%|s|sec(?:onds?|ondes?)?|segundos?|MB|Mo|min(?:utes?|utos?)?)\)/i;
    for (const d of listed) expect(tr(l)(d.labelKey), d.id).not.toMatch(unit);
  });

  it('shows the unit next to A4, tempo, swing, fades, data limits and the sleep timeout', () => {
    const unitOf = (id: string) => get(id).unitKey ?? UNITS[id];
    expect(unitOf('core.music.a4')).toBe('settings.unit.hz');
    expect(unitOf('metronome.tempo')).toBe('settings.unit.bpm');
    expect(unitOf('metronome.swing')).toBe('settings.unit.percent');
    expect(unitOf('drone.fadeIn')).toBe('settings.unit.seconds');
    expect(unitOf('drone.fadeOut')).toBe('settings.unit.seconds');
    expect(unitOf('core.storage.maxDataMb')).toBe('settings.unit.mb');
    expect(unitOf('core.storage.maxFileMb')).toBe('settings.unit.mb');
    expect(unitOf('core.wakeLock.timeoutMinutes')).toBe('settings.unit.minutes');
    expect(LANGS.map((l) => tr(l)('settings.unit.mb'))).toEqual(['MB', 'MB', 'Mo']);
  });

  it('every tool feature has a hint, and every hint key has a text in EN, ES and FR', () => {
    for (const tool of registry.list()) {
      for (const f of tool.features) {
        expect(f.hintKey, `${tool.id}.${f.id}`).toBeDefined();
        expect(get(`${tool.id}.feature.${f.id}`).hintKey).toBe(f.hintKey);
      }
    }
    const keys = new Set([
      ...listed.map((d) => d.hintKey).filter((k): k is string => k !== undefined),
      ...Object.values(HINTS),
      'settings.visibility.intro',
    ]);
    for (const l of LANGS) for (const k of keys) expect(tr(l)(k), `${l} ${k}`).not.toBe(k);
  });

  it('uses the tool terms in French', () => {
    const fr = tr('fr');
    expect(fr('tuner.settings.tuning')).toBe("Accord de l'instrument");
    expect(fr('tuner.feature.cents')).toBe('Cents et fréquence');
    expect(fr('core.music.transposition.Bb')).toBe('Instrument en Si♭');
    expect(fr('settings.visibility.intro')).toBe(
      'Décochez pour simplifier l’écran. C’est seulement masqué.',
    );
    expect(fr('tuner.feature.strings.hint')).toBe('Seulement avec un accord de cordes.');
  });

  it('does not list Tempérament while it has one option', () => {
    expect(isListed(get('core.music.temperament'), pickers)).toBe(false);
    expect(listed.some((d) => d.id === 'core.music.temperament')).toBe(false);
  });
});
