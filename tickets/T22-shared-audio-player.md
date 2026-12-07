# T22 — Shared audio player

Issue: #22 · Labels: `scope:mvp`, `phase:2`, `tool:player`

**Goal:** Player component used by Recorder and Looper.

**Blocked by:** T13 (#13), T05 (#5), T26 (#61)

**Blocks:** T23 (#23), T24 (#24)

## Acceptance
- [x] Waveform with seek
- [x] Speed change with pitch kept (document library choice)
- [x] A–B loop support
- [x] Works with stored data and imported files
- [x] Data rules (SPEC §13 D9): holds pointers (content ids), not bytes; edits are non-destructive (new id); respects the data space limit

Spec: [docs/SPEC.md](../docs/SPEC.md)
