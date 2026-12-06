# T09 — Backup and restore

Issue: #9 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Protect local data and move devices. Split by T27 (settings file, history) and T28 (data backup file, add-only restore), SPEC §13 D8.

**Blocked by:** T05 (#5), T07 (#7)

**Blocks:** T25 (#25), T27 (#62), T28 (#63)

## Acceptance
- [x] Full backup file incl. audio (split into a settings file and a data backup file by T27/T28, SPEC §13 D8)
- [x] Restore all or chosen parts
- [x] Works to move phone → tablet
- [x] Clear warning that browser data clearing erases local data

Spec: [docs/SPEC.md](../docs/SPEC.md)
