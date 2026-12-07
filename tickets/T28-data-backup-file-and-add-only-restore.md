# T28 — Data backup file and add-only restore

Issue: #63 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Data channel: a plain data backup file, restored by adding missing ids only (SPEC §13 D8).

**Blocked by:** T26 (#61), T09 (#9)

**Blocks:** T25 (#25)

## Acceptance
- [ ] Data backup file holds pieces and their content, takes, tracks and audio; no settings; never offered as a link
- [ ] File carries a plain format number; a file from a newer app is refused (no 'at my own risk')
- [ ] Restore: tick which parts; adds the ids that are missing, never deletes, never replaces existing ids
- [ ] Restoring data never changes any setting (test)
- [ ] No snapshots, no settings-style migrations or defaults
- [ ] Warning that clearing browser data erases local data kept
- [ ] Moving phone → tablet works with a settings file (T27) plus a data backup file

Spec: [docs/SPEC.md](../docs/SPEC.md)
