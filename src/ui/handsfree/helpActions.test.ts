import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { createSettingsEngine } from '../../core/settings';
import {
  handsFreeSettings,
  keyboardEnabled,
  pedalEnabled,
  tapZoneEnabled,
} from '../../core/handsfree';
import { wakeLockTimeoutMinutes } from '../../core/wakelock';
import { allTables, createTranslate } from '../../core/i18n';
import type { ToolDefinition } from '../../core/tools';
import Probe from './ActionTool.svelte';
import HandsFreeHelp from './HandsFreeHelp.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

const tool: ToolDefinition = {
  id: 'metronome',
  nameKey: 'metronome.name',
  icon: Probe as never,
  features: [],
  settings: [],
  actions: [{ id: 'toggle', labelKey: 'metronome.toggle', defaultKeys: [' '] }],
  component: Probe as never,
};
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

async function open(off: boolean) {
  const settings = createSettingsEngine();
  settings.register(wakeLockTimeoutMinutes);
  for (const d of handsFreeSettings) settings.register(d);
  const scope = { tool: 'metronome' };
  if (off) {
    await settings.set(keyboardEnabled, 'tool', false, scope);
    await settings.set(pedalEnabled, 'tool', false, scope);
    await settings.set(tapZoneEnabled, 'tool', false, scope);
  } else {
    await settings.set(tapZoneEnabled, 'tool', true, scope);
  }
  app = mount(HandsFreeHelp, {
    target: document.body,
    props: { settings, tool, scope, t: createTranslate(() => 'en', allTables), onClose: () => {} },
  });
  flushSync();
}

describe('hands-free help message actions (T44)', () => {
  it('handsfree.off, handsfree.availability and handsfree.tapZone.off lead to Hands-free', async () => {
    await open(true);
    const href = (id: string) => q(id)?.getAttribute('href');
    expect(href('handsfree-keyboard-off-action')).toBe('#/settings/handsfree');
    expect(href('handsfree-pedal-off-action')).toBe('#/settings/handsfree');
    expect(href('handsfree-availability-action')).toBe('#/settings/handsfree');
    expect(href('handsfree-tapzone-action')).toBe('#/settings/handsfree/core.handsfree.tapZone');
    expect(q('handsfree-tapzone')?.textContent?.trim()).toBe('Off.');
  });

  it('shows no off-action while everything is on', async () => {
    await open(false);
    expect(q('handsfree-keyboard-off-action')).toBeNull();
    expect(q('handsfree-tapzone-action')).toBeNull();
    expect(q('handsfree-availability-action')).not.toBeNull();
  });
});
