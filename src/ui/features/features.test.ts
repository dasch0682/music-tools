import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { createSettingsEngine, type SettingsApi } from '../../core/settings';
import { registerToolFeatures, type ToolDefinition } from '../../core/tools';
import { SettingsScreen } from '../settings';
import { Shell } from '../shell';
import FakeTool from './FakeTool.svelte';

const fake: ToolDefinition = {
  id: 'tuner',
  nameKey: 'tuner.name',
  icon: FakeTool as never,
  features: [
    { id: 'note', labelKey: 'tuner.f.note', level: 'basic' },
    { id: 'cents', labelKey: 'tuner.f.cents', level: 'advanced' },
    { id: 'needle', labelKey: 'tuner.f.needle', level: 'advanced' },
  ],
  settings: [],
  component: FakeTool as never,
};

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

function render(settings?: SettingsApi) {
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(Shell, {
    target,
    props: {
      tools: [fake],
      presets: [{ id: 'p1', name: 'Guitar', toolIds: ['tuner'] }],
      languages: ['en'],
      language: 'en',
      t: createTranslate(() => 'en', allTables),
      onLanguage: () => {},
      settings,
    },
  });
  flushSync();
  const q = (sel: string) => target.querySelector<HTMLElement>(sel);
  const open = (testid: string) => {
    q(`[data-testid="${testid}"]`)?.click();
    flushSync();
  };
  return { target, q, open };
}

describe('feature visibility in the shell (T11)', () => {
  it('shows basic features directly and advanced ones inside More', () => {
    const settings = createSettingsEngine();
    registerToolFeatures(settings, fake);
    const { q, open } = render(settings);
    open('launch-all');
    expect(q('[data-testid="f-note"]')).not.toBeNull();
    const more = q('[data-testid="more"]');
    expect(more?.textContent).toContain('More');
    expect(more?.contains(q('[data-testid="f-cents"]'))).toBe(true);
    expect(more?.contains(q('[data-testid="f-needle"]'))).toBe(true);
    expect(more?.contains(q('[data-testid="f-note"]'))).toBe(false);
  });

  it('hides a feature, and More when all advanced features are hidden', async () => {
    const settings = createSettingsEngine();
    registerToolFeatures(settings, fake);
    const { q, open } = render(settings);
    open('launch-all');
    await settings.set('tuner.feature.cents', 'app', false);
    flushSync();
    expect(q('[data-testid="f-cents"]')).toBeNull();
    expect(q('[data-testid="more"]')).not.toBeNull();
    await settings.set('tuner.feature.needle', 'app', false);
    flushSync();
    expect(q('[data-testid="more"]')).toBeNull();
    await settings.set('tuner.feature.note', 'app', false);
    flushSync();
    expect(q('[data-testid="f-note"]')).toBeNull();
  });

  it('hides in All tools only: the preset keeps showing the feature', async () => {
    const settings = createSettingsEngine();
    registerToolFeatures(settings, fake);
    await settings.set('tuner.feature.note', 'tool', false, { tool: 'tuner' });
    const all = render(settings);
    all.open('launch-all');
    expect(all.q('[data-testid="f-note"]')).toBeNull();
    if (app) unmount(app);
    document.body.innerHTML = '';
    const preset = render(settings);
    preset.open('launch-preset-p1');
    expect(preset.q('[data-testid="f-note"]')).not.toBeNull();
  });

  it('lists features as toggles in the settings menu for All tools and presets', () => {
    const settings = createSettingsEngine();
    registerToolFeatures(settings, fake);
    const target = document.createElement('div');
    document.body.append(target);
    app = mount(SettingsScreen, {
      target,
      props: {
        settings,
        tools: [fake],
        toolIds: ['tuner'],
        preset: undefined,
        initialTool: 'tuner',
        t: createTranslate(() => 'en', allTables),
        onClose: () => {},
        drawer: 'tuner',
        onDrawer: () => {},
        onBack: () => {},
      },
    });
    flushSync();
    const ids = [...target.querySelectorAll<HTMLElement>('[data-setting]')].map(
      (e) => e.dataset.setting,
    );
    expect(ids).toEqual(
      expect.arrayContaining(['tuner.feature.note', 'tuner.feature.cents', 'tuner.feature.needle']),
    );
  });
});
