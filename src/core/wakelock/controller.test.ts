import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStubWakeLockPort, createWakeLockController } from './controller';
import { wakeLockTimeoutMinutes } from './settings';
import { createStubSettings } from '../settings/stub';

const MIN = 60_000;
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('wake lock controller', () => {
  it('holds the lock while a tool tab is shown and releases when it is left', async () => {
    const port = createStubWakeLockPort();
    const c = createWakeLockController(port);
    c.setToolShown(true);
    await flush();
    expect(port.held).toBe(1);
    c.setToolShown(false);
    await flush();
    expect(port.held).toBe(0);
  });

  it('releases after the inactivity timeout (default 10 min), input re-acquires', async () => {
    const port = createStubWakeLockPort();
    const c = createWakeLockController(port);
    c.setToolShown(true);
    await vi.advanceTimersByTimeAsync(9 * MIN);
    c.userInput(); // e.g. a foot-pedal key restarts the timeout
    await vi.advanceTimersByTimeAsync(9 * MIN);
    expect(port.held).toBe(1);
    await vi.advanceTimersByTimeAsync(1 * MIN);
    expect(port.held).toBe(0);
    expect(c.wanted).toBe(false);
    c.userInput();
    await flush();
    expect(port.held).toBe(1);
  });

  it('uses the configured timeout', async () => {
    const port = createStubWakeLockPort();
    const c = createWakeLockController(port, 2);
    c.setToolShown(true);
    await vi.advanceTimersByTimeAsync(2 * MIN);
    expect(port.held).toBe(0);
    c.setTimeoutMinutes(5);
    await flush();
    expect(port.held).toBe(1);
  });

  it('cannot be disabled: the controller has no on/off switch', () => {
    const c = createWakeLockController(createStubWakeLockPort());
    expect('setEnabled' in c).toBe(false);
  });

  it('does not keep a lock granted after it stopped being wanted', async () => {
    const port = createStubWakeLockPort();
    const c = createWakeLockController(port);
    c.setToolShown(true);
    c.setToolShown(false); // before acquire resolves
    await flush();
    expect(port.held).toBe(0);
  });
});

it('does not retry in a loop when the lock is refused', async () => {
  const acquire = vi.fn(async () => null);
  const c = createWakeLockController({ acquire });
  c.setToolShown(true);
  await flush();
  expect(acquire).toHaveBeenCalledOnce();
  c.userInput();
  await flush();
  expect(acquire).toHaveBeenCalledTimes(2);
});

describe('core.wakeLock.timeoutMinutes setting', () => {
  it('is an app-level number defaulting to 10 minutes', async () => {
    const s = createStubSettings();
    const def = s.register(wakeLockTimeoutMinutes);
    expect(s.get(def)).toBe(10);
    await s.set(def, 'app', 20);
    expect(s.get(def)).toBe(20);
    expect(() => s.set(def, 'preset', 5, { preset: 'p1' })).toThrow();
  });
});
