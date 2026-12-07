import type { SettingsDoc, SettingsState } from '../schema';
import type { StoredItem } from '../storage';

/** The last this many safety snapshots are kept; the oldest is removed first (SPEC §7). */
export const MAX_SAFETY_SNAPSHOTS = 10;

/** Why a safety snapshot was taken (what was about to happen). */
export type SnapshotReason =
  /** Before "Accept as is": its newest one is the undo. */
  | 'accept'
  /** Before "Keep in history". */
  | 'keep'
  /** Before going back to an entry or snapshot. */
  | 'goBack'
  /** Before an undo. */
  | 'undo'
  /** Before a preset import (share link or file). */
  | 'import';

/**
 * One item of the settings history, kept in the `history` store. Settings and presets only,
 * never data (SPEC §13 D8, D11); stamped with the schema and app versions like every payload.
 */
export interface HistoryRecord extends StoredItem, SettingsDoc {
  id: string;
  kind: 'safety' | 'named';
  /** ms since epoch. */
  createdAt: number;
  /** Safety snapshots only. */
  reason?: SnapshotReason;
  /** Named entries only. */
  name?: string;
  comment?: string;
  /** Safety snapshot of an "Accept as is" that was already undone. */
  undone?: boolean;
  appVersion: string;
}

export type HistoryItem = Omit<HistoryRecord, 'entries' | 'presets'> & {
  /** How many settings values and presets it holds (for the list). */
  entryCount: number;
  presetCount: number;
};

export class HistoryError extends Error {
  constructor(
    readonly code: 'unknown' | 'name' | 'nothing-to-undo' | 'save',
    message: string,
  ) {
    super(message);
    this.name = 'HistoryError';
  }
}

export type { SettingsState };
