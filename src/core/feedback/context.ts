import { APP_VERSION, SETTINGS_SCHEMA_VERSION } from '../schema';
import type { FeedbackContext, FeedbackEnvironment, FeedbackScreen } from './types';

/** The parts of `window` the context reads (so a test can pass a plain object). */
export interface EnvironmentSource {
  navigator: { userAgent: string };
  innerWidth: number;
  innerHeight: number;
  devicePixelRatio: number;
}

/**
 * Browser text and screen size. The plain user-agent string is used: `navigator.userAgentData`
 * is not read because its support is unverified (SPEC §14).
 */
export function readEnvironment(source: EnvironmentSource): FeedbackEnvironment {
  const w = Math.round(source.innerWidth);
  const h = Math.round(source.innerHeight);
  return {
    userAgent: String(source.navigator.userAgent ?? ''),
    viewportWidth: w,
    viewportHeight: h,
    pixelRatio: source.devicePixelRatio || 1,
    orientation: w > h ? 'landscape' : 'portrait',
  };
}

/** Pure: joins the screen the user came from, the language and the environment. */
export function buildContext(
  screen: FeedbackScreen,
  language: string,
  env: FeedbackEnvironment,
): FeedbackContext {
  return {
    view: screen.view,
    ...(screen.tool !== undefined && { tool: screen.tool }),
    ...(screen.mode !== undefined && { mode: screen.mode }),
    appVersion: APP_VERSION,
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    language,
    ...env,
  };
}
