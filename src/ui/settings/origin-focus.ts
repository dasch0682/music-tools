/**
 * Closing the settings returns to the screen of the message, with the focus on the action that
 * opened them (T44). `MessageAction` remembers itself when clicked; the shell restores the focus
 * when the settings close, or forgets it when they are opened another way.
 */
let origin: { el: HTMLElement; id: string } | undefined;

export function rememberActionOrigin(el: HTMLElement): void {
  origin = { el, id: el.dataset.messageAction ?? '' };
}

export const hasActionOrigin = (): boolean => origin !== undefined;

export function forgetActionOrigin(): void {
  origin = undefined;
}

/** Focus the action that opened the settings (or the same action if the message was redrawn). */
export function restoreActionFocus(): void {
  const found = origin;
  origin = undefined;
  if (!found) return;
  const el = found.el.isConnected
    ? found.el
    : document.querySelector<HTMLElement>(`[data-message-action="${found.id}"]`);
  el?.focus();
}
