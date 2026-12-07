import type { SettingsFile } from '../schema';

/** Feedback categories (SPEC §14). */
export const FEEDBACK_CATEGORIES = ['bug', 'idea', 'other'] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const isFeedbackCategory = (v: unknown): v is FeedbackCategory =>
  typeof v === 'string' && (FEEDBACK_CATEGORIES as readonly string[]).includes(v);

/** The view the user came from: launch screen, All tools or a preset (never its name). */
export type FeedbackView = 'launch' | 'all-tools' | 'preset';

/** What the shell knows about the screen below the form (captured when the form opens). */
export interface FeedbackScreen {
  view: FeedbackView;
  /** Id of the tool whose tab is shown, if any. */
  tool?: string | undefined;
  /** Mode of that tool, if it has modes. */
  mode?: string | undefined;
}

/** What the browser reports (`readEnvironment`). */
export interface FeedbackEnvironment {
  userAgent: string;
  viewportWidth: number;
  viewportHeight: number;
  pixelRatio: number;
  orientation: 'portrait' | 'landscape';
}

/**
 * Everything the app adds to the user's text (SPEC §14 "Context"). No account, no id, no
 * location, no tracking; the preset's name is never included.
 */
export interface FeedbackContext extends FeedbackScreen, FeedbackEnvironment {
  appVersion: string;
  schemaVersion: number;
  /** UI language code. */
  language: string;
}

/** A screenshot the user picked (goes only into the file). */
export interface FeedbackScreenshot {
  name: string;
  /** MIME type, e.g. `image/png`. */
  type: string;
  /** Size in bytes. */
  size: number;
  /** Base64 of the file's bytes. */
  data: string;
}

/** The settings snapshot is a settings file (settings channel, SPEC §13 D8): no data. */
export type FeedbackSnapshot = SettingsFile;

/** What the user wrote and chose, plus the captured context. */
export interface FeedbackDraft {
  category: FeedbackCategory;
  text: string;
  context: FeedbackContext;
  snapshot?: FeedbackSnapshot | undefined;
  screenshot?: FeedbackScreenshot | undefined;
}
