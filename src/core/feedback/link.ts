import { feedbackBody, feedbackTitle } from './text';
import type { FeedbackDraft } from './types';

/**
 * Longest GitHub link offered, in characters (SPEC §13 D7, D19). A starting value until L19
 * measures the real cut-off; longer feedback goes in the file.
 */
export const MAX_FEEDBACK_LINK_LENGTH = 2000;

export const FEEDBACK_REPO = 'dasch0682/mustrain';
export const FEEDBACK_LABEL = 'feedback';

/** New-issue URL with encoded title, body (the preview text) and the `feedback` label. */
export function buildIssueUrl(draft: FeedbackDraft): string {
  const query = [
    ['title', feedbackTitle(draft)],
    ['body', feedbackBody(draft)],
    ['labels', FEEDBACK_LABEL],
  ]
    .map(([k, v]) => `${k}=${encodeURIComponent(v ?? '')}`)
    .join('&');
  return `https://github.com/${FEEDBACK_REPO}/issues/new?${query}`;
}

export type LinkOffer =
  | { offered: true; url: string; length: number }
  | { offered: false; reason: 'screenshot' | 'too-long'; length: number };

/** The link is offered only without a screenshot and up to `MAX_FEEDBACK_LINK_LENGTH`. */
export function offerLink(draft: FeedbackDraft): LinkOffer {
  const url = buildIssueUrl(draft);
  if (draft.screenshot) return { offered: false, reason: 'screenshot', length: url.length };
  if (url.length > MAX_FEEDBACK_LINK_LENGTH) {
    return { offered: false, reason: 'too-long', length: url.length };
  }
  return { offered: true, url, length: url.length };
}
