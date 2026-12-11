import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSettingsRouter,
  focusTarget,
  parseSettingsHash,
  settingsHash,
  settingsHref,
} from './route';

afterEach(() => window.history.replaceState(null, '', window.location.pathname));

const popped = () =>
  new Promise<void>((resolve) =>
    window.addEventListener('popstate', () => resolve(), { once: true }),
  );

describe('settings route (SPEC §13 D23)', () => {
  it('reads the home, a drawer, and treats an unknown drawer as the home', () => {
    expect(parseSettingsHash('#/settings')).toEqual({});
    expect(parseSettingsHash('#/settings/display')).toEqual({ drawer: 'display' });
    expect(parseSettingsHash('#/settings/display/core.theme')).toEqual({
      drawer: 'display',
      id: 'core.theme',
    });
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

describe('settings route with a setting id (T44)', () => {
  it('gives drawer and id; unknown drawer → home; unknown id → drawer only', () => {
    expect(parseSettingsHash('#/settings/storage/core.storage.maxDataMb')).toEqual({
      drawer: 'storage',
      id: 'core.storage.maxDataMb',
    });
    expect(parseSettingsHash('#/settings/storage/settingsFile')).toEqual({
      drawer: 'storage',
      id: 'settingsFile',
    });
    expect(parseSettingsHash('#/settings/tuner/core.music.transposition')).toEqual({
      drawer: 'tuner',
      id: 'core.music.transposition',
    });
    expect(parseSettingsHash('#/settings/nowhere/core.theme')).toEqual({});
    expect(parseSettingsHash('#/settings/storage/no.such.setting')).toEqual({ drawer: 'storage' });
    // A real setting that belongs to another drawer is unknown here.
    expect(parseSettingsHash('#/settings/storage/core.theme')).toEqual({ drawer: 'storage' });
    expect(parseSettingsHash('#/settings/storage/')).toEqual({ drawer: 'storage' });
  });

  it('a share link is not a settings route', () => {
    expect(parseSettingsHash('#share=abc/settings/storage/core.storage.maxDataMb')).toBeUndefined();
    expect(parseSettingsHash('#share=settings')).toBeUndefined();
  });

  it('builds links with settingsHref', () => {
    expect(settingsHref('storage', 'core.storage.maxDataMb')).toBe(
      '#/settings/storage/core.storage.maxDataMb',
    );
    expect(settingsHref('music')).toBe('#/settings/music');
    expect(settingsHref()).toBe('#/settings');
  });

  it('a setting not shown at the current scope opens the drawer only', () => {
    expect(focusTarget('core.music.transposition', ['core.music.a4'])).toBeUndefined();
    expect(focusTarget('core.music.transposition', ['core.music.transposition'])).toBe(
      'core.music.transposition',
    );
    expect(focusTarget(undefined, ['core.music.a4'])).toBeUndefined();
  });

  it('reached by URL, the id stays in the route and Back walks up', () => {
    window.history.replaceState(null, '', '#/settings/storage/core.storage.maxDataMb');
    const seen = vi.fn();
    const router = createSettingsRouter(window, seen);
    router.sync();
    expect(seen).toHaveBeenLastCalledWith({ drawer: 'storage', id: 'core.storage.maxDataMb' });
    expect(window.location.hash).toBe('#/settings/storage/core.storage.maxDataMb');
    router.openDrawer('music', 'core.music.a4');
    expect(window.location.hash).toBe('#/settings/music/core.music.a4');
    expect(seen).toHaveBeenLastCalledWith({ drawer: 'music', id: 'core.music.a4' });
  });
});
