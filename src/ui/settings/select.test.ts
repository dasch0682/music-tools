import { describe, expect, it } from 'vitest';
import { createStubSettings, type SettingDef } from '../../core/settings';
import { defsForTarget, isListed, overridesBelow, targetLevel, targetScope } from './select';

const base = { labelKey: 'x.label', levels: ['app', 'preset', 'tool', 'piece'] as const };
const num: SettingDef<number> = { ...base, id: 'core.a4', type: 'number', default: 440 };
const flag: SettingDef<boolean> = { ...base, id: 'core.flag', type: 'boolean', default: false };
const appFlag: SettingDef<boolean> = { ...flag, id: 'core.appFlag', levels: ['app'] };
const hidden: SettingDef<boolean> = { ...flag, id: 'core.hidden', hidden: true };
const json: SettingDef<string[]> = { ...base, id: 'core.list', type: 'json', default: [] };
const text: SettingDef<string> = { ...base, id: 'core.text', type: 'string', default: '' };
const choice: SettingDef<string> = {
  ...text,
  id: 'core.choice',
  default: 'a',
  options: [
    { value: 'a', labelKey: 'x.a' },
    { value: 'b', labelKey: 'x.b' },
  ],
};
const tunerOwn: SettingDef<number> = { ...num, id: 'tuner.sensitivity' };
const metroOwn: SettingDef<number> = { ...num, id: 'metronome.tempo' };
const all = [num, flag, appFlag, hidden, json, text, choice, tunerOwn, metroOwn];
const toolIds = ['tuner', 'metronome'];
const ids = (defs: SettingDef[]) => defs.map((d) => d.id);

describe('settings menu selection', () => {
  it('lists settings the generic UI has a control for', () => {
    expect(all.filter((d) => isListed(d)).map((d) => d.id)).toEqual([
      'core.a4',
      'core.flag',
      'core.appFlag',
      'core.choice',
      'tuner.sensitivity',
      'metronome.tempo',
    ]);
  });

  it('whole app: every listed setting allowed at app level', () => {
    expect(ids(defsForTarget(all, { kind: 'app' }, toolIds))).toEqual([
      'core.a4',
      'core.flag',
      'core.appFlag',
      'core.choice',
      'tuner.sensitivity',
      'metronome.tempo',
    ]);
  });

  it('per tool: shared settings and its own, not other tools’ nor app-only ones', () => {
    expect(ids(defsForTarget(all, { kind: 'tool', tool: 'tuner' }, toolIds))).toEqual([
      'core.a4',
      'core.flag',
      'core.choice',
      'tuner.sensitivity',
    ]);
  });

  it('maps targets to cascade level and scope', () => {
    expect([targetLevel({ kind: 'app' }), targetScope({ kind: 'app' })]).toEqual(['app', {}]);
    expect(targetScope({ kind: 'preset', preset: 'p1' })).toEqual({ preset: 'p1' });
    expect(targetScope({ kind: 'tool', tool: 'tuner' })).toEqual({ tool: 'tuner' });
    expect(targetScope({ kind: 'tool', tool: 'tuner', preset: 'p1' })).toEqual({
      preset: 'p1',
      tool: 'tuner',
    });
  });

  it('counts the values "set for all" would clear, never pieces', async () => {
    const s = createStubSettings();
    s.register(num);
    await s.set(num, 'preset', 441, { preset: 'p1' });
    await s.set(num, 'tool', 442, { preset: 'p1', tool: 'tuner' });
    await s.set(num, 'tool', 442, { preset: 'p2', tool: 'tuner' });
    await s.set(num, 'tool', 442, { tool: 'tuner' });
    await s.set(num, 'piece', 443, { piece: 'pc' });
    expect(overridesBelow(s, num, { kind: 'app' })).toBe(4);
    expect(overridesBelow(s, num, { kind: 'preset', preset: 'p1' })).toBe(1);
    expect(overridesBelow(s, num, { kind: 'tool', tool: 'tuner' })).toBe(0);
  });

  it('does not list a setting with a single option until it has a second one (T40)', () => {
    const one: SettingDef<string> = { ...choice, options: [{ value: 'a', labelKey: 'x.a' }] };
    const two: SettingDef<string> = {
      ...one,
      options: [...(one.options ?? []), { value: 'b', labelKey: 'x.b' }],
    };
    expect(isListed(one)).toBe(false);
    expect(isListed(two)).toBe(true);
    // A picker cannot bring back a setting whose own options are a single one.
    expect(ids(defsForTarget([one, two], { kind: 'app' }, toolIds))).toEqual(['core.choice']);
  });

  it('lists json and free-text settings when a picker is given (SPEC §13 D6)', () => {
    const pickers = {
      'core.list': { multiple: true, options: [{ value: 'a', label: 'A' }] },
      'core.text': { options: [{ value: '', label: 'None' }] },
      'core.hidden': { options: [{ value: 'x', label: 'X' }] },
    };
    expect(isListed(json, pickers)).toBe(true);
    expect(isListed(text, pickers)).toBe(true);
    expect(isListed(hidden, pickers)).toBe(false);
    expect(ids(defsForTarget(all, { kind: 'app' }, toolIds, pickers))).toContain('core.list');
  });
});
