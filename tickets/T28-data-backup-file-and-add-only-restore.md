# T28 — Data backup file and add-only restore

Issue: #63 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Data channel: a plain data backup file, restored by adding missing ids only (SPEC §13 D8).

**Blocked by:** T26 (#61), T09 (#9)

**Blocks:** T25 (#25)

## Acceptance
- [x] Data backup file holds pieces and their content, takes, tracks and audio; no settings; never offered as a link
- [x] File carries a plain format number; a file from a newer app is refused (no 'at my own risk')
- [x] Restore: tick which parts; adds the ids that are missing, never deletes, never replaces existing ids
- [x] Restoring data never changes any setting (test)
- [x] No snapshots, no settings-style migrations or defaults
- [x] Warning that clearing browser data erases local data kept
- [x] Moving phone → tablet works with a settings file (T27) plus a data backup file

Spec: [docs/SPEC.md](../docs/SPEC.md)
