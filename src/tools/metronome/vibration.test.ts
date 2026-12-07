import { describe, expect, it, vi } from 'vitest';
import { VIBRATE_MS, canVibrate, vibrate, vibrationFor } from './vibration';

describe('vibration', () => {
  it('vibrates longer on the loud beat, not on off beats or subdivisions', () => {
    expect(vibrationFor({ accent: 'loud', sub: 0 })).toBe(VIBRATE_MS.loud);
    expect(vibrationFor({ accent: 'normal', sub: 0 })).toBe(VIBRATE_MS.beat);
    expect(vibrationFor({ accent: 'soft', sub: 0 })).toBe(VIBRATE_MS.beat);
    expect(vibrationFor({ accent: 'off', sub: 0 })).toBe(0);
    expect(vibrationFor({ accent: 'loud', sub: 1 })).toBe(0);
  });

  it('uses the Vibration API only where it exists', () => {
    const nav = { vibrate: vi.fn(() => true) };
    expect(canVibrate(nav)).toBe(true);
    vibrate(30, nav);
    expect(nav.vibrate).toHaveBeenCalledWith(30);
    vibrate(0, nav);
    expect(nav.vibrate).toHaveBeenCalledTimes(1);
    expect(canVibrate({})).toBe(false);
    expect(canVibrate(undefined)).toBe(false);
    expect(() => vibrate(30, {})).not.toThrow();
    const refusing = {
      vibrate: () => {
        throw new Error('no');
      },
    };
    expect(() => vibrate(30, refusing)).not.toThrow();
  });
});
