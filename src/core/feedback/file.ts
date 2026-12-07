import { SETTINGS_FILE_APP, type SettingsFile } from '../schema';
import {
  isFeedbackCategory,
  type FeedbackCategory,
  type FeedbackContext,
  type FeedbackDraft,
  type FeedbackScreenshot,
} from './types';

/**
 * The feedback file (SPEC §14, §13 D19). `format` is a plain number: a file from a newer app
 * is refused by the importer (T31), as for the data backup file. Its content is the draft
 * itself, so rendering it again gives the preview text (`feedbackPreview`).
 */
export const FEEDBACK_FILE_APP = 'mustrain-feedback';
export const FEEDBACK_FILE_FORMAT = 1;
export const FEEDBACK_FILE_EXTENSION = '.mustrain-feedback.json';
export const FEEDBACK_FILE_TYPE = 'application/json';

export interface FeedbackFile {
  app: typeof FEEDBACK_FILE_APP;
  format: number;
  /** ISO time the file was made. */
  createdAt: string;
  category: FeedbackCategory;
  text: string;
  context: FeedbackContext;
  snapshot?: SettingsFile;
  screenshot?: FeedbackScreenshot;
}

export class FeedbackFileError extends Error {
  constructor(
    readonly code: 'format' | 'format-version',
    message: string,
  ) {
    super(message);
    this.name = 'FeedbackFileError';
  }
}

export function buildFeedbackFile(draft: FeedbackDraft, now: Date = new Date()): FeedbackFile {
  return {
    app: FEEDBACK_FILE_APP,
    format: FEEDBACK_FILE_FORMAT,
    createdAt: now.toISOString(),
    category: draft.category,
    text: draft.text,
    context: draft.context,
    ...(draft.snapshot && { snapshot: draft.snapshot }),
    ...(draft.screenshot && { screenshot: draft.screenshot }),
  };
}

export const feedbackFileText = (file: FeedbackFile) => JSON.stringify(file, null, 2);

/** `mustrain-feedback-2026-12-07.mustrain-feedback.json` */
export const feedbackFileName = (date: Date = new Date()) =>
  `mustrain-feedback-${date.toISOString().slice(0, 10)}${FEEDBACK_FILE_EXTENSION}`;

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';

/** Text of a feedback file back to its draft. Throws `FeedbackFileError`. */
export function parseFeedbackFile(text: string): FeedbackDraft {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new FeedbackFileError('format', 'Not a feedback file');
  }
  if (!isObject(raw) || raw.app !== FEEDBACK_FILE_APP || !Number.isInteger(raw.format)) {
    throw new FeedbackFileError('format', 'Not a feedback file');
  }
  if ((raw.format as number) > FEEDBACK_FILE_FORMAT) {
    throw new FeedbackFileError('format-version', 'Made by a newer app');
  }
  if (!isFeedbackCategory(raw.category) || typeof raw.text !== 'string' || !isObject(raw.context)) {
    throw new FeedbackFileError('format', 'Not a feedback file');
  }
  const snapshot = isObject(raw.snapshot) && raw.snapshot.app === SETTINGS_FILE_APP;
  return {
    category: raw.category,
    text: raw.text,
    context: raw.context as unknown as FeedbackContext,
    ...(snapshot && { snapshot: raw.snapshot as unknown as SettingsFile }),
    ...(isObject(raw.screenshot) && {
      screenshot: raw.screenshot as unknown as FeedbackScreenshot,
    }),
  };
}
