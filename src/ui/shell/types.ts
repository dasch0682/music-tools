/** What the shell needs to know about a preset. T07 (#7) supplies the real list. */
export interface PresetSummary {
  id: string;
  name: string;
  /** Ids of the preset's tools, in tab order. */
  toolIds: readonly string[];
}

/** Where the shell is: launch screen, All tools, or one preset. */
export type ShellView = { kind: 'launch' } | { kind: 'all' } | { kind: 'preset'; id: string };
