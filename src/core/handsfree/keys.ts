import type { ToolAction } from '../tools/types';
import type { PedalMap } from './settings';

/** Compare keys case-insensitively for single characters ("a" = "A"); named keys as they are. */
export const normalizeKey = (key: string): string => (key.length === 1 ? key.toLowerCase() : key);

/** Action the big tap zone triggers (SPEC §8: tap anywhere = play/stop). */
export const TOGGLE_ACTION = 'toggle';

export interface HandsFreeState {
  actions: readonly ToolAction[];
  keyboard: boolean;
  pedal: boolean;
  pedalKeys: PedalMap;
}

/** Default keyboard keys of an action (empty when none). */
export const shortcutKeys = (action: ToolAction): readonly string[] => action.defaultKeys ?? [];

/**
 * Which action a pressed key triggers. Pedal keys are checked first; a disabled control is
 * ignored. Returns undefined when no enabled mapping matches.
 */
export function resolveAction(state: HandsFreeState, key: string): string | undefined {
  const k = normalizeKey(key);
  const hit = (keys: readonly string[] | undefined) => keys?.some((x) => normalizeKey(x) === k);
  if (state.pedal) {
    const a = state.actions.find((action) => hit(state.pedalKeys[action.id]));
    if (a) return a.id;
  }
  if (state.keyboard) {
    const a = state.actions.find((action) => hit(action.defaultKeys));
    if (a) return a.id;
  }
  return undefined;
}

/** Readable name of a key for the help list (`' '` → `Space`; the label of a named key is its name). */
export function keyLabel(key: string): string {
  if (key === ' ') return 'Space';
  return key.length === 1 ? key.toUpperCase() : key;
}

/** True when the event target takes typed text (shortcuts must not fire there). */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean } | null;
  const tag = el?.tagName?.toLowerCase();
  return (
    tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable === true
  );
}
