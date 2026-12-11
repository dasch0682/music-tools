/**
 * Hash route of the settings (SPEC §13 D23): `#/settings` is the home, `#/settings/<drawer>` a
 * drawer, `#/settings/<drawer>/<id>` a drawer with one setting (or entry) to show (T44). An
 * unknown drawer is the home; an id the drawer does not know is left out (drawer only). Whether
 * a known setting is shown at the drawer's current scope is decided when the drawer renders
 * (`focusTarget`). Browser Back goes drawer → home → closed. Other fragments (share links,
 * `#share=…`, T08) are not touched.
 */
import { isDrawerId, isKnownTarget, type DrawerId } from './drawers';

export interface SettingsRoute {
  /** Omitted = the home. */
  drawer?: DrawerId;
  /** Setting id or entry id to show in the drawer; omitted = the drawer only. */
  id?: string;
}

export function parseSettingsHash(hash: string): SettingsRoute | undefined {
  const match = /^#\/settings(?:\/(.*))?$/.exec(hash);
  if (!match) return undefined;
  const [drawer = '', id = ''] = match[1]?.split('/') ?? [];
  if (!isDrawerId(drawer)) return {};
  return id !== '' && isKnownTarget(drawer, id) ? { drawer, id } : { drawer };
}

/** The route of a drawer, or of one setting or entry in it (`#/settings/storage/core.storage.maxDataMb`). */
export const settingsHash = (drawer?: DrawerId, id?: string): string =>
  drawer ? `#/settings/${drawer}${id ? `/${id}` : ''}` : '#/settings';

/** Link to a drawer or to one setting or entry in it; tools use this, never a hand-built hash. */
export const settingsHref = settingsHash;

/**
 * What a drawer should scroll to and focus: the id when the drawer shows it now (`shown` = ids of
 * the settings and entries on screen), otherwise nothing, so only the drawer opens (a setting not
 * shown at the drawer's current scope, T44).
 */
export const focusTarget = (id: string | undefined, shown: Iterable<string>): string | undefined =>
  id !== undefined && [...shown].includes(id) ? id : undefined;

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
  const push = (d: number, drawer?: DrawerId, id?: string) =>
    win.history.pushState({ [DEPTH]: d }, '', settingsHash(drawer, id));
  const replaceHome = () => win.history.replaceState({ [DEPTH]: 1 }, '', settingsHash());

  /** Follow the address bar (start, Back/Forward, typed or followed link). */
  function sync() {
    const route = parseSettingsHash(win.location.hash);
    if (route && depth() === 0) {
      // Reached by URL: put the closed app and the home underneath, so Back walks up.
      win.history.replaceState(null, '', base());
      push(1);
      if (route.drawer) push(2, route.drawer, route.id);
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
    openDrawer(drawer: DrawerId, id?: string) {
      push(depth() + 1, drawer, id);
      onChange(id ? { drawer, id } : { drawer });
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
