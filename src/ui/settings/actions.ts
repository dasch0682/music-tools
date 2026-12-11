import type { DrawerId } from './drawers';

/**
 * Where an action button in a message leads (T44): one place of the settings. Messages use these constants through `MessageAction`, so tools never build a hash by hand.
 */
export interface MessageActionDef {
  /** Stable id (kept on the button, used to give the focus back after the settings close). */
  id: string;
  /** Visible label (i18n key); the component adds the "›". */
  labelKey: string;
  /** Accessible name (i18n key): starts with the visible label and names the target. */
  nameKey: string;
  to: { drawer: DrawerId; id?: string };
}

const settings = (
  id: string,
  drawer: DrawerId,
  settingId?: string,
  keys: { label?: string; name?: string } = {},
): MessageActionDef => ({
  id,
  labelKey: keys.label ?? `settings.action.${id}`,
  nameKey: keys.name ?? `settings.action.${id}.name`,
  to: settingId === undefined ? { drawer } : { drawer, id: settingId },
});

export const ACTIONS = {
  /** Notes and tuning drawer. */
  music: settings('music', 'music'),
  /** The Tuner's own transposition, at the current view's scope (SPEC §13 D21). */
  transposition: settings('transposition', 'tuner', 'core.music.transposition'),
  /** Hands-free drawer. */
  handsfree: settings('handsfree', 'handsfree'),
  /** Hands-free drawer, at the tap zone row. */
  tapZone: settings('tapZone', 'handsfree', 'core.handsfree.tapZone'),
} as const satisfies Record<string, MessageActionDef>;
