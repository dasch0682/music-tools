# T29 — Cleanup helper

Issue: #64 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Let the user free space safely; nothing is deleted without confirmation (SPEC §13 D9).

**Blocked by:** T26 (#61), T02 (#2), T04 (#4)

**Blocks:** T23 (#23), T25 (#25)

## Acceptance
- [ ] Storage bar: used / unused / free before the space limit
- [ ] Tab 'Unused for over a month': data not pointed to by anything for over a month, with size, age and listen
- [ ] Tab 'Largest 10 files': sorted by size; used ones shown but not deletable there
- [ ] Tick items and confirm 'Delete selected (N MB)'; used data is never offered for deletion
- [ ] Reachable from settings and when the space limit blocks a recording
- [ ] All strings via i18n keys (EN/ES/FR)

Spec: [docs/SPEC.md](../docs/SPEC.md)
