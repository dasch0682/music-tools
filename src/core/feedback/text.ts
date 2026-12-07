import type { FeedbackDraft } from './types';

/**
 * The text of the feedback: the preview, the GitHub issue body and the base of the file.
 * Kept in English on purpose: it is read in the repo, whatever the UI language is.
 */

const TITLE_MAX = 70;

export function feedbackTitle(draft: Pick<FeedbackDraft, 'category' | 'text'>): string {
  const firstLine = draft.text.trim().split(/\r?\n/)[0] ?? '';
  const short = firstLine.length > TITLE_MAX ? `${firstLine.slice(0, TITLE_MAX - 1)}…` : firstLine;
  return `[${draft.category}] ${short}`.trim();
}

const kb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function feedbackBody(draft: FeedbackDraft): string {
  const c = draft.context;
  const where = [
    c.view === 'all-tools' ? 'All tools' : c.view === 'preset' ? 'a preset' : 'launch screen',
    ...(c.tool !== undefined ? [`tab: ${c.tool}`] : []),
    ...(c.mode !== undefined ? [`mode: ${c.mode}`] : []),
  ].join(', ');
  const lines = [
    `**Category:** ${draft.category}`,
    '',
    draft.text.trim(),
    '',
    '### Context',
    `- Screen: ${where}`,
    `- App version: ${c.appVersion}`,
    `- Settings schema version: ${c.schemaVersion}`,
    `- Language: ${c.language}`,
    `- Browser: ${c.userAgent}`,
    `- Viewport: ${c.viewportWidth}x${c.viewportHeight}, pixel ratio ${c.pixelRatio}, ${c.orientation}`,
  ];
  if (draft.screenshot) {
    lines.push(
      `- Screenshot: ${draft.screenshot.name} (${draft.screenshot.type}, ${kb(draft.screenshot.size)}), in the feedback file`,
    );
  }
  if (draft.snapshot) {
    lines.push('', '### Settings snapshot', '```json', JSON.stringify(draft.snapshot), '```');
  }
  return lines.join('\n');
}

/** Everything the preview shows, in one string (title and body). */
export function feedbackPreview(draft: FeedbackDraft): string {
  return `${feedbackTitle(draft)}\n\n${feedbackBody(draft)}`;
}
