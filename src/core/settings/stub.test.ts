import { describe, expect, it } from 'vitest';
import { createStubSettings } from './stub';
import type { SettingDef } from './types';

const a4: SettingDef<number> = {
  id: 'core.a4',
  type: 'number',
  default: 440,
  levels: ['app', 'preset', 'tool', 'piece'],
  labelKey: 'core.settings.a4',
};
const appOnly: SettingDef<string> = { ...a4, id: 'core.x', default: 'a', levels: ['app'] } as never;

describe('stub settings', () => {
  it('returns the default, then the most specific level set', () => {
    const s = createStubSettings();
    s.register(a4);
    const scope = { preset: 'p1', tool: 'tuner' };
    expect(s.get('core.a4', scope)).toBe(440);
    s.set('core.a4', 'app', 442);
    expect(s.get('core.a4', scope)).toBe(442);
    s.set('core.a4', 'tool', 415, scope);
    expect(s.get('core.a4', scope)).toBe(415);
    expect(s.source('core.a4', scope)).toBe('tool');
    expect(s.get('core.a4', { preset: 'p2', tool: 'tuner' })).toBe(442);
  });

  it('setForAll clears lower levels everywhere', () => {
    const s = createStubSettings();
    s.register(a4);
    s.set('core.a4', 'tool', 415, { preset: 'p1', tool: 'tuner' });
    s.set('core.a4', 'preset', 432, { preset: 'p2' });
    s.setForAll('core.a4', 'app', 441);
    expect(s.get('core.a4', { preset: 'p1', tool: 'tuner' })).toBe(441);
    expect(s.get('core.a4', { preset: 'p2' })).toBe(441);
  });

  it('All tools has no preset layer', () => {
    const s = createStubSettings();
    s.register(a4);
    s.set('core.a4', 'preset', 432, { preset: 'p1' });
    expect(s.get('core.a4', { tool: 'tuner' })).toBe(440);
  });

  it('rejects disallowed levels and notifies subscribers', () => {
    const s = createStubSettings();
    s.register(appOnly);
    expect(() => s.set('core.x', 'tool', 'b', { tool: 't' })).toThrow();
    let n = 0;
    const off = s.subscribe('core.x', () => n++);
    s.set('core.x', 'app', 'b');
    off();
    s.set('core.x', 'app', 'c');
    expect(n).toBe(1);
  });
});
