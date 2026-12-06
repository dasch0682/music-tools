import type { TextSizeChoice, ThemeChoice } from './settings';
import { TEXT_SCALE_PERCENT } from './settings';

/**
 * The `data-theme` value for the root element. `system` removes the attribute so the CSS
 * media query (`prefers-color-scheme`) decides, see `src/app.css`.
 */
export function themeAttribute(theme: ThemeChoice): 'light' | 'dark' | undefined {
  return theme === 'system' ? undefined : theme;
}

/** Root font size in percent, e.g. 125 for the large step. */
export function textScalePercent(size: TextSizeChoice): number {
  return TEXT_SCALE_PERCENT[size];
}

/** Writes the theme and text size onto the root element. Pure DOM write, no storage. */
export function applyAppearance(root: HTMLElement, theme: ThemeChoice, size: TextSizeChoice): void {
  const attr = themeAttribute(theme);
  if (attr === undefined) delete root.dataset.theme;
  else root.dataset.theme = attr;
  root.style.fontSize = `${textScalePercent(size)}%`;
}
