# T37 — Plural forms in translations

Issue: #99 · Labels: `scope:mvp`, `phase:2`, `tool:core`

**Goal:** Give the i18n layer real plural support, so text with a count reads right in EN, ES and FR ("1 valeur", "2 valeurs"; no "1 valeurs", no "file(s)"). Model: sonnet, because it is a small, bounded change in `src/core/i18n` plus a mechanical conversion of the existing count strings. Design: a plural text is stored as keys `<key>.one` and `<key>.other` (optional `<key>.many`), with `{count}` inside; `t(key, { count })` picks the form with `Intl.PluralRules(<language>).select(count)`, falls back to `<key>.other`, then to `<key>` as today. No plural rule is hard-coded. Convert: `cleanup.confirm.text`, `cleanup.deleted`, `cleanup.row.used`, `history.notice.unknown`, `history.notice.invalid`, `history.notice.pieces`, `history.manager.safetyHint`, `shell.launch.toolCount`, `backup.restore.audioCount`, `sharing.import.values`, `sharing.import.skipped`, `sharing.import.unknownTools`, `metronome.countIn.bars`. Leave `settings.setForAll` alone: T39 replaces it. This ticket may edit the i18n files of `src/ui/cleanup`, `src/ui/history`, `src/ui/shell`, `src/ui/backup`, `src/ui/sharing`, `src/tools/metronome` (only the keys listed) and `src/core/i18n`. Runs in parallel with T35 and T38; T38 also edits `src/tools/metronome/i18n/*.json` (other keys): rebase before merge. Decisions: record SPEC §13 D26 (plural texts use `<key>.one` / `<key>.other` (+ optional `.many`) chosen by `Intl.PluralRules`; no "(s)" plural marks in UI text); update AGENTS.md "i18n keys" with the rule. Decision propagation sweep: AGENTS.md, `src/core/i18n` comments; list the swept files in the PR. Out of scope: other wording changes (T45); new messages (T44).

**Blocked by:** none

**Blocks:** T39 (#101)

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [x] [RL1] `translate` with `{ count }` picks `.one` or `.other` with `Intl.PluralRules` for EN, ES and FR (tests for 0, 1, 2 and 1000000 in each language); a missing `.many` falls back to `.other`; a key without plural forms works as before
- [x] [RL1] Key check (`keys.test.ts`): a plural key counts as present when `.one` and `.other` exist in EN, ES and FR; `.many` is optional per language; a source call `t('x.y', { count })` passes when `x.y.other` exists
- [x] [RL1] The 13 strings listed in the goal are converted; no EN, ES or FR UI string has a plural mark glued to a word (regex `\w\((s|es)\)`); unit marks after a space such as "Entrée (s)" (seconds, `drone.fade.in` / `drone.fade.out`) are not matched
- [x] [RL2] Cleanup helper confirmation shows "Delete 1 selected file" and "Delete 2 selected files" (FR: "1 fichier", "2 fichiers"); screenshots EN and FR at 360x740
- [x] [RL1] SPEC §13 D26 recorded with `Affects:`; AGENTS.md "i18n keys" names the plural rule; swept files listed in the PR under "Decision propagation"
- [x] [RL1] No setting added, renamed, removed or reinterpreted: the settings schema snapshot test passes without a version bump

Spec: [docs/SPEC.md](../docs/SPEC.md)
