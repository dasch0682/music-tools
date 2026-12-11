/**
 * Hash route of the settings (SPEC §13 D23): `#/settings` is the home, `#/settings/<drawer>` a
 * drawer; an unknown drawer is the home. A further `/<settingId>` segment is reserved for T44 and
 * ignored for now. Browser Back goes drawer → home → closed. Other fragments (share links,
 * `#share=…`, T08) are not touched.
 */
import { isDrawerId, type DrawerId } from './drawers';

export interface SettingsRoute {
  /** Omitted = the home. */
  drawer?: DrawerId;
}

export function parseSettingsHash(hash: string): SettingsRoute | undefined {
  const match = /^#\/settings(?:\/(.*))?$/.exec(hash);
  if (!match) return undefined;
  const id = match[1]?.split('/')[0] ?? '';
  return isDrawerId(id) ? { drawer: id } : {};
}

export const settingsHash = (drawer?: DrawerId): string =>
  drawer ? `#/settings/${drawer}` : '#/settings';

/** Key in `history.state`: how many entries above the closed settings the current one is. */
const DEPTH = 'mustrainSettings';

export function createSettingsRouter(
  win: Window,
  onChange: (route: SettingsRoute | undefined) => void,
) {
  const depth = (): number => {
    const value = (win.history.state as Record<string, unknown> | null)?.[DEPTH];
    return typeof value === 'number' ? value : 0;
  };
  const base = () => win.location.pathname + win.location.search;
  const push = (d: number, drawer?: DrawerId) =>
    win.history.pushState({ [DEPTH]: d }, '', settingsHash(drawer));
  const replaceHome = () => win.history.replaceState({ [DEPTH]: 1 }, '', settingsHash());

  /** Follow the address bar (start, Back/Forward, typed or followed link). */
  function sync() {
    const route = parseSettingsHash(win.location.hash);
    if (route && depth() === 0) {
      // Reached by URL: put the closed app and the home underneath, so Back walks up.
      win.history.replaceState(null, '', base());
      push(1);
      if (route.drawer) push(2, route.drawer);
    }
    onChange(route);
  }

  return {
    sync,
    /** Listen to the address bar; returns the function that stops it. */
    listen(): () => void {
      win.addEventListener('popstate', sync);
      win.addEventListener('hashchange', sync);
      return () => {
        win.removeEventListener('popstate', sync);
        win.removeEventListener('hashchange', sync);
      };
    },
    open() {
      push(1);
      onChange({});
    },
    openDrawer(drawer: DrawerId) {
      push(depth() + 1, drawer);
      onChange({ drawer });
    },
    /** From a drawer to the home. */
    back() {
      if (depth() >= 2) win.history.back();
      else replaceHome();
      onChange({});
    },
    close() {
      const d = depth();
      if (d > 0) win.history.go(-d);
      else win.history.replaceState(null, '', base());
      onChange(undefined);
    },
  };
}
