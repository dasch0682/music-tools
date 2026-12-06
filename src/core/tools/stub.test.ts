import { describe, expect, it } from 'vitest';
import { createToolRegistry } from './stub';
import type { ToolDefinition } from './types';

const tool = (id: string): ToolDefinition => ({
  id,
  nameKey: `${id}.name`,
  icon: (() => {}) as never,
  features: [{ id: 'note', labelKey: `${id}.note`, level: 'basic' }],
  actions: [{ id: 'toggle', labelKey: `${id}.actions.toggle`, defaultKeys: [' '] }],
  settings: [],
  component: (() => {}) as never,
});

describe('tool registry', () => {
  it('registers in order, finds by id, rejects duplicates', () => {
    const r = createToolRegistry();
    r.register(tool('tuner'));
    r.register(tool('metronome'));
    expect(r.list().map((t) => t.id)).toEqual(['tuner', 'metronome']);
    expect(r.get('tuner')?.nameKey).toBe('tuner.name');
    expect(() => r.register(tool('tuner'))).toThrow();
  });
});
