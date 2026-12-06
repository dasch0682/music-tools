import { describe, expect, it } from 'vitest';
import { createStubSettings } from './stub';
import type { SettingDef } from './types';

const a4: SettingDef<number> = {
  id: 'core.a4',
  type: 'number',
  default: 440,
  levels: ['app', 'preset', 'tool', 'piece'],
  labelKey: 'core.settings.a4',
  min: 415,
  max: 466,
};
const appOnly: SettingDef<string> = {
  id: 'core.x',
  type: 'enum',
  default: 'a',
  levels: ['app'],
  labelKey: 'core.settings.x',
  options: [
    { value: 'a', labelKey: 'core.settings.x.a' },
    { value: 'b', labelKey: 'core.settings.x.b' },
  ],
};

const setup = () => {
  const s = createStubSettings();
  return { s, a4: s.register(a4), x: s.register(appOnly) };
};

describe('stub settings', () => {
  it('returns the default, then the most specific level set', async () => {
    const { s, a4 } = setup();
    const scope = { preset: 'p1', tool: 'tuner' };
    expect(s.get(a4, scope)).toBe(440);
    await s.set(a4, 'app', 442);
    expect(s.get(a4, scope)).toBe(442);
    await s.set(a4, 'tool', 415, scope);
    expect(s.get(a4, scope)).toBe(415);
    expect(s.source(a4, scope)).toBe('tool');
    expect(s.get(a4, { preset: 'p2', tool: 'tuner' })).toBe(442);
    await s.set(a4, 'piece', 430, { ...scope, piece: 'pc1' });
    expect(s.get(a4, { ...scope, piece: 'pc1' })).toBe(430);
  });

  it('keeps tool values per preset and separately for All tools', async () => {
    const { s, a4 } = setup();
    await s.set(a4, 'tool', 415, { preset: 'p1', tool: 'tuner' });
    await s.set(a4, 'tool', 432, { tool: 'tuner' });
    expect(s.get(a4, { preset: 'p1', tool: 'tuner' })).toBe(415);
    expect(s.get(a4, { tool: 'tuner' })).toBe(432);
    expect(s.get(a4, { preset: '*', tool: 'tuner' })).toBe(440);
  });

  it('setForAll at app clears presets and tools', async () => {
    const { s, a4 } = setup();
    await s.set(a4, 'tool', 415, { preset: 'p1', tool: 'tuner' });
    await s.set(a4, 'tool', 415, { tool: 'tuner' });
    await s.set(a4, 'preset', 432, { preset: 'p2' });
    await s.setForAll(a4, 'app', 441);
    expect(s.entries({ id: 'core.a4' })).toEqual([
      { id: 'core.a4', level: 'app', scope: {}, value: 441 },
    ]);
  });

  it('setForAll never clears piece values', async () => {
    const { s, a4 } = setup();
    const scope = { preset: 'p1', tool: 'tuner', piece: 'pc1' };
    await s.set(a4, 'piece', 430, scope);
    await s.setForAll(a4, 'app', 441);
    await s.setForAll(a4, 'preset', 442, scope);
    await s.setForAll(a4, 'tool', 443, scope);
    expect(s.entries({ level: 'piece' })).toEqual([
      { id: 'core.a4', level: 'piece', scope: { piece: 'pc1' }, value: 430 },
    ]);
    expect(s.get(a4, scope)).toBe(430);
    expect(s.get(a4, { preset: 'p1', tool: 'tuner' })).toBe(443);
  });

  it('setForAll at a preset clears only its own tools', async () => {
    const { s, a4 } = setup();
    await s.set(a4, 'tool', 415, { preset: 'p1', tool: 'tuner' });
    await s.set(a4, 'tool', 415, { preset: 'p2', tool: 'tuner' });
    await s.setForAll(a4, 'preset', 432, { preset: 'p1' });
    expect(s.get(a4, { preset: 'p1', tool: 'tuner' })).toBe(432);
    expect(s.get(a4, { preset: 'p2', tool: 'tuner' })).toBe(415);
  });

  it('All tools has no preset layer', async () => {
    const { s, a4 } = setup();
    await s.set(a4, 'preset', 432, { preset: 'p1' });
    expect(s.get(a4, { tool: 'tuner' })).toBe(440);
  });

  it('stores structured values', async () => {
    const s = createStubSettings();
    const accents = s.register<readonly string[]>({
      id: 'metronome.accents',
      type: 'json',
      default: ['loud', 'normal', 'normal', 'normal'],
      levels: ['app', 'preset', 'tool'],
      labelKey: 'metronome.settings.accents',
    });
    await s.set(accents, 'app', ['loud', 'soft', 'off']);
    expect(s.get(accents)).toEqual(['loud', 'soft', 'off']);
  });

  it('rejects disallowed levels, missing scope and duplicate ids', () => {
    const { s, a4, x } = setup();
    expect(() => s.set(x, 'tool', 'b', { tool: 't' })).toThrow();
    expect(() => s.set(a4, 'tool', 415)).toThrow();
    expect(() => s.register(appOnly)).toThrow();
  });

  it('subscribe emits at once, then only when the resolved value changes for its scope', async () => {
    const { s, a4 } = setup();
    const seen: Array<[number, string]> = [];
    const off = s.subscribe(a4, { preset: 'p1', tool: 'tuner' }, (v, src) => seen.push([v, src]));
    await s.set(a4, 'tool', 415, { preset: 'p2', tool: 'tuner' }); // other preset: no emit
    await s.set(a4, 'app', 442);
    off();
    await s.set(a4, 'app', 443);
    expect(seen).toEqual([
      [440, 'default'],
      [442, 'app'],
    ]);
  });
});
