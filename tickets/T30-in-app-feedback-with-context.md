# T30 — In-app feedback with context

Issue: #86 · Labels: `scope:mvp`, `phase:2`, `tool:core`, `review:human`

**Goal:** Let a user send feedback from where the problem happened, with its context, as a pre-filled GitHub issue link or a feedback file (SPEC §14, §13 D19).

**Blocked by:** T02 (#2), T04 (#4), T27 (#62)

**Blocks:** T25 (#25), T31 (#87)

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [x] [RL1] Context builder in src/core/feedback (pure TypeScript): screen/tool id and tab, All tools or preset (never the preset name), app version, settings schema version, UI language, browser (user-agent text; `navigator.userAgentData` support unverified), screen size (viewport, pixel ratio, orientation); captured from the screen the user came from; no account, id, location or tracking
- [x] [RL1] Settings snapshot: the current settings payload from the settings channel (T27, SPEC §13 D8) with schema and app versions; test that a store holding audio, takes, tracks and pieces' content yields a snapshot with none of it
- [x] [RL2] Entry 'Send feedback' in the settings menu and reachable from every screen incl. the launch screen; the form has category (bug/idea/other), required free text, optional settings-snapshot tick (default on), optional screenshot, and a preview showing exactly what will be sent, updated live; nothing is sent or stored before an output is chosen
- [x] [RL1] GitHub link builder: new-issue URL of dasch0682/mustrain with encoded title, body (same text as the preview) and label `feedback`; offered only up to `MAX_FEEDBACK_LINK_LENGTH` (2000 characters until L19 settles the real cut-off, SPEC §13 D7); longer, or with a screenshot, the link is not offered and the file is, with a short explanation
- [x] [RL1] Feedback file builder: versioned (plain format number), holds category, text, context, the snapshot if ticked and the screenshot if chosen; its content equals the preview; a sample file per format version is kept for the T31 importer
- [x] [RL2] Screenshot: chosen by the user from a file picker, thumbnail in the preview, size and type checked, goes only into the file, never captured automatically (no screen-capture API used)
- [x] [RL2] Link opens in a new tab with `noopener` (test intercepts the open and checks the URL, no network); file download works with the network off
- [x] [RL1] Privacy: using the form makes no network request from the app and writes nothing to storage (test); no analytics
- [x] [RL2] All strings via i18n keys (src/core/feedback/i18n, EN/ES/FR); screenshots of the form at phone width in all three languages
- [x] [RL1] No new setting; if one becomes necessary, the settings schema version, migration and old-sample-file test rules apply (SPEC §13 D8)
- [ ] [RL3] On a real Android phone (Chrome) and a real iPhone (Safari): open the form from a tool, send the link and submit a real issue on GitHub; with a user without write access check whether the `labels` parameter is applied; download the file, attach it to an issue and note which file extensions GitHub accepts; record the real new-issue URL length that works. Checklist in docs/checklists/T30-phone-feedback.md; results reported in the PR; unknowns stay marked

Spec: [docs/SPEC.md](../docs/SPEC.md)
