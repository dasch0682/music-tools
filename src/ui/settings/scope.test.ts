import { describe, expect, it } from 'vitest';
import { drawerScope, hasScope, scopeTarget } from './scope';

describe('drawer scope (SPEC §13 D31: one view, no selector)', () => {
  it('writes All tools in a tool drawer and the whole app elsewhere', () => {
    expect(drawerScope('tuner', true)).toBe('all');
    expect(drawerScope('tuner', false)).toBe('app');
    expect(drawerScope('music', true)).toBe('app');
    expect(hasScope('display')).toBe(true);
    expect(hasScope('language')).toBe(false);
  });

  it('maps each choice to a level and scope', () => {
    expect(scopeTarget('tuner', 'app')).toEqual({ kind: 'app' });
    expect(scopeTarget('tuner', 'all')).toEqual({ kind: 'tool', tool: 'tuner' });
    expect(scopeTarget('display', 'app')).toEqual({ kind: 'app' });
  });
});
