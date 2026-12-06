# T23 — Recorder

Issue: #23 · Labels: `scope:mvp`, `phase:2`, `tool:recorder`

**Goal:** Record yourself and listen back.

**Blocked by:** T22 (#22), T11 (#11), T26 (#61), T29 (#64)

**Blocks:** T25 (#25), L04 (#29), L06 (#31)

## Acceptance
- [ ] Record + play
- [ ] Saved takes list (name, date, note)
- [ ] Playback speed
- [ ] Export/share audio file
- [ ] Storage meter (used / unused / free before the space limit); at the limit recording is blocked and the cleanup helper (T29) is offered
- [ ] Open in looper
- [ ] Data rules (SPEC §13 D9): takes hold pointers (content ids), not bytes; edits are non-destructive (new id); respects the data space limit

Spec: [docs/SPEC.md](../docs/SPEC.md)
