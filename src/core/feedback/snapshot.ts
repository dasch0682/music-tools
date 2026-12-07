import { buildSettingsFile, type SettingsState } from '../schema';
import type { FeedbackSnapshot } from './types';

/**
 * The settings snapshot (SPEC §14, §13 D8, D19): the settings payload of the settings channel,
 * with schema and app versions. Built only from settings values and presets; takes, tracks,
 * audio and pieces' content are not settings and cannot get in. A preset's name is user text
 * and is shown in the preview, where the user can untick the snapshot.
 */
export function buildSnapshot(state: SettingsState, now: Date = new Date()): FeedbackSnapshot {
  return buildSettingsFile({ entries: state.entries, presets: state.presets }, now);
}
