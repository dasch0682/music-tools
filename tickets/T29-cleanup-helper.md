# T29 — Cleanup helper

Issue: #64 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Let the user free space safely; nothing is deleted without confirmation (SPEC §13 D9).

**Blocked by:** T26 (#61), T02 (#2), T04 (#4)

**Blocks:** T23 (#23), T25 (#25)

## Acceptance
- [x] Storage bar covers data only: used / unused / free before the space limit, with the limit and the real room left shown (SPEC §13 D11, D12)
- [x] Tab 'Unused for over a month': data not pointed to by anything for over a month, counted from when the last pointer was removed (date recorded by T26, SPEC §13 D10), with size, age and listen
- [x] Tab 'Largest 10 files': sorted by size; used ones shown but not deletable there
- [x] Tick items and confirm 'Delete selected (N MB)'; used data is never offered for deletion
- [x] Reachable from settings and when the space limit blocks a recording
- [x] All strings via i18n keys (EN/ES/FR)

Spec: [docs/SPEC.md](../docs/SPEC.md)
