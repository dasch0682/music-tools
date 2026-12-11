import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSettingsRouter, parseSettingsHash, settingsHash } from './route';

afterEach(() => window.history.replaceState(null, '', window.location.pathname));

const popped = () =>
  new Promise<void>((resolve) =>
    window.addEventListener('popstate', () => resolve(), { once: true }),
  );

describe('settings route (SPEC §13 D23)', () => {
  it('reads the home, a drawer, and treats an unknown drawer as the home', () => {
    expect(parseSettingsHash('#/settings')).toEqual({});
    expect(parseSettingsHash('#/settings/display')).toEqual({ drawer: 'display' });
    expect(parseSettingsHash('#/settings/display/core.theme')).toEqual({ drawer: 'display' });
    expect(parseSettingsHash('#/settings/unknown')).toEqual({});
    expect(parseSettingsHash('#share=abc')).toBeUndefined();
    expect(parseSettingsHash('#/settingsx')).toBeUndefined();
    expect(parseSettingsHash('')).toBeUndefined();
    expect(settingsHash()).toBe('#/settings');
    expect(settingsHash('music')).toBe('#/settings/music');
  });

  it('Back goes drawer → home → closed', async () => {
    const seen = vi.fn();
    const router = createSettingsRouter(window, seen);
    const stop = router.listen();
    router.open();
    router.openDrawer('display');
    expect(window.location.hash).toBe('#/settings/display');
    let done = popped();
    window.history.back();
    await done;
    expect(seen).toHaveBeenLastCalledWith({});
    done = popped();
    window.history.back();
    await done;
    expect(seen).toHaveBeenLastCalledWith(undefined);
    expect(window.location.hash).toBe('');
    stop();
  });

  it('close from a drawer leaves no settings hash', async () => {
    const seen = vi.fn();
    const router = createSettingsRouter(window, seen);
    router.open();
    router.openDrawer('music');
    const done = popped();
    router.close();
    expect(seen).toHaveBeenLastCalledWith(undefined);
    await done;
    expect(window.location.hash).toBe('');
  });

  it('a drawer reached by URL has the home underneath', async () => {
    window.history.replaceState(null, '', '#/settings/display');
    const seen = vi.fn();
    const router = createSettingsRouter(window, seen);
    router.sync();
    expect(seen).toHaveBeenLastCalledWith({ drawer: 'display' });
    const done = popped();
    window.history.back();
    await done;
    expect(window.location.hash).toBe('#/settings');
  });

  it('leaves a share link alone', () => {
    window.history.replaceState(null, '', '#share=abc');
    const seen = vi.fn();
    createSettingsRouter(window, seen).sync();
    expect(seen).toHaveBeenLastCalledWith(undefined);
    expect(window.location.hash).toBe('#share=abc');
  });
});
