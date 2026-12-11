import { describe, expect, it } from 'vitest';
import { defaultScope, scopeChoices, scopeTarget } from './scope';

const inPreset = { preset: 'x', tools: ['tuner', 'drone'] };
const allTools = { tools: ['tuner', 'metronome', 'drone'] };
const launch = { tools: [] };

describe('scope selector (SPEC §13 D25)', () => {
  it('offers the scopes of the view', () => {
    expect(scopeChoices('tuner', inPreset)).toEqual(['app', 'preset']);
    expect(scopeChoices('metronome', inPreset)).toEqual(['app']);
    expect(scopeChoices('tuner', allTools)).toEqual(['app', 'all']);
    expect(scopeChoices('tuner', launch)).toEqual(['app']);
    expect(scopeChoices('music', inPreset)).toEqual(['app', 'preset']);
    expect(scopeChoices('display', allTools)).toEqual(['app']);
    expect(scopeChoices('language', inPreset)).toEqual([]);
  });

  it('starts on the view’s scope when offered, else the whole app', () => {
    expect(defaultScope('tuner', inPreset)).toBe('preset');
    expect(defaultScope('metronome', inPreset)).toBe('app');
    expect(defaultScope('drone', allTools)).toBe('all');
    expect(defaultScope('handsfree', inPreset)).toBe('preset');
    expect(defaultScope('tuner', launch)).toBe('app');
  });

  it('maps each choice to a level and scope', () => {
    expect(scopeTarget('tuner', 'app', 'x')).toEqual({ kind: 'app' });
    expect(scopeTarget('tuner', 'preset', 'x')).toEqual({
      kind: 'tool',
      tool: 'tuner',
      preset: 'x',
    });
    expect(scopeTarget('tuner', 'all', undefined)).toEqual({ kind: 'tool', tool: 'tuner' });
    expect(scopeTarget('music', 'preset', 'x')).toEqual({ kind: 'preset', preset: 'x' });
    expect(scopeTarget('display', 'app', 'x')).toEqual({ kind: 'app' });
  });
});
