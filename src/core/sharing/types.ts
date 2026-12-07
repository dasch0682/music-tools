import type { SettingLevel, SettingValue } from '../settings';

/**
 * Current payload version (the layout of the payload). Bump when the shape changes; older
 * versions stay readable. The settings schema version and app version (SPEC §13 D8, T27) are
 * separate fields of the payload.
 */
export const SHARE_VERSION = 1;

/** Marker so a file or link of another app is rejected early. */
export const SHARE_APP = 'mustrain';

/** One shared value. `tool` is set for tool-level values, omitted for preset-level ones. */
export interface SharedEntry {
  id: string;
  level: Extract<SettingLevel, 'preset' | 'tool'>;
  tool?: string;
  value: SettingValue;
}

/**
 * What is shared (SPEC §6): name, tools in tab order, and the modes and recorded settings
 * (modes are the `core.toolMode` entries). App-level and piece-level values are never shared.
 */
export interface SharePayload {
  app: typeof SHARE_APP;
  v: number;
  /**
   * Settings schema version and app version that made the payload (T27, SPEC §13 D8). Links made
   * before T27 have neither: they count as schema version 0 and are migrated.
   */
  schemaVersion?: number;
  appVersion?: string;
  name: string;
  tools: string[];
  entries: SharedEntry[];
}

/** What the import dialog shows before the user confirms. */
export interface SharePreview {
  name: string;
  /** Tools that exist in this app, in tab order. */
  tools: string[];
  /** Tool ids in the payload that this app does not have (dropped). */
  unknownTools: string[];
  /** Values that will be imported. */
  entryCount: number;
  /** Values dropped: unknown setting, level not allowed, invalid value, or unknown tool. */
  skippedCount: number;
  /** Set when the payload was older and was migrated: the schema version it came from. */
  upgradedFrom?: number;
  /** The payload was made by a newer version and is loaded at the user's own risk. */
  newer?: boolean;
  /** Schema version of this app (what an upgrade went to). */
  schemaVersion: number;
}

export class ShareError extends Error {
  constructor(
    readonly code: 'format' | 'version' | 'newer' | 'size' | 'empty',
    message: string,
  ) {
    super(message);
    this.name = 'ShareError';
  }
}
