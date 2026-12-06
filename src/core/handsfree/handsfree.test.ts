import { describe, expect, it } from 'vitest';
import { createStubSettings } from '../settings/stub';
import type { ToolAction } from '../tools/types';
import {
  handsFreeSettings,
  isTypingTarget,
  keyLabel,
  keyboardEnabled,
  pedalEnabled,
  pedalKeys,
  resolveAction,
  tapZoneEnabled,
  type HandsFreeState,
} from './index';

const actions: ToolAction[] = [
  { id: 'toggle', labelKey: 'x.toggle', defaultKeys: [' '] },
  { id: 'tempoUp', labelKey: 'x.up', defaultKeys: ['ArrowUp'] },
  { id: 'tempoDown', labelKey: 'x.down', defaultKeys: ['ArrowDown'] },
  { id: 'noKeys', labelKey: 'x.none' },
];
const state = (over: Partial<HandsFreeState> = {}): HandsFreeState => ({
  actions,
  keyboard: true,
  pedal: true,
  pedalKeys: {},
  ...over,
});

describe('resolveAction', () => {
  it('maps default keyboard keys to actions', () => {
    expect(resolveAction(state(), ' ')).toBe('toggle');
    expect(resolveAction(state(), 'ArrowUp')).toBe('tempoUp');
    expect(resolveAction(state(), 'q')).toBeUndefined();
  });
  it('maps pedal keys per action', () => {
    const s = state({ pedalKeys: { toggle: ['PageDown'], tempoUp: ['b'] } });
    expect(resolveAction(s, 'PageDown')).toBe('toggle');
    expect(resolveAction(s, 'B')).toBe('tempoUp');
  });
  it('ignores a disabled control', () => {
    const s = state({ pedalKeys: { toggle: ['PageDown'] } });
    expect(resolveAction({ ...s, pedal: false }, 'PageDown')).toBeUndefined();
    expect(resolveAction({ ...s, keyboard: false }, ' ')).toBeUndefined();
    expect(resolveAction({ ...s, keyboard: false }, 'PageDown')).toBe('toggle');
  });
  it('ignores pedal keys of actions the tool does not have', () => {
    expect(resolveAction(state({ pedalKeys: { gone: ['x'] } }), 'x')).toBeUndefined();
  });
});

it('labels keys and spots typing targets', () => {
  expect(keyLabel(' ')).toBe('Space');
  expect(keyLabel('a')).toBe('A');
  expect(keyLabel('ArrowUp')).toBe('ArrowUp');
  expect(isTypingTarget(document.createElement('input'))).toBe(true);
  expect(isTypingTarget(document.createElement('button'))).toBe(false);
  expect(isTypingTarget(null)).toBe(false);
});

describe('availability through the cascade', () => {
  it('keyboard and pedal default on, tap zone off; each can be set per level and tool', async () => {
    const s = createStubSettings();
    for (const d of handsFreeSettings) s.register(d);
    expect(s.get(keyboardEnabled)).toBe(true);
    expect(s.get(pedalEnabled)).toBe(true);
    expect(s.get(tapZoneEnabled)).toBe(false);
    await s.set(pedalEnabled, 'app', false);
    await s.set(pedalEnabled, 'tool', true, { preset: 'p1', tool: 'metronome' });
    expect(s.get(pedalEnabled, { tool: 'tuner' })).toBe(false);
    expect(s.get(pedalEnabled, { preset: 'p1', tool: 'metronome' })).toBe(true);
    await s.set(tapZoneEnabled, 'preset', true, { preset: 'p1' });
    expect(s.get(tapZoneEnabled, { preset: 'p1', tool: 'tuner' })).toBe(true);
    expect(s.get(tapZoneEnabled, { tool: 'tuner' })).toBe(false);
  });
  it('pedal keys are kept per tool and per preset', async () => {
    const s = createStubSettings();
    for (const d of handsFreeSettings) s.register(d);
    await s.set(pedalKeys, 'tool', { toggle: ['PageDown'] }, { preset: 'p1', tool: 'metronome' });
    expect(s.get(pedalKeys, { preset: 'p1', tool: 'metronome' })).toEqual({ toggle: ['PageDown'] });
    expect(s.get(pedalKeys, { tool: 'metronome' })).toEqual({});
    expect(() => s.set(pedalKeys, 'app', {})).toThrow();
  });
});
