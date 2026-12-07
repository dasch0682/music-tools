# T24 — Looper

Issue: #24 · Labels: `scope:mvp`, `phase:2`, `tool:looper`

**Goal:** Practise along with a track.

**Blocked by:** T22 (#22), T11 (#11), T26 (#61)

**Blocks:** T25 (#25), L05 (#30), L06 (#31)

## Acceptance
- [x] Import audio or video file (audio used)
- [x] Simple track list
- [x] A–B loop
- [x] Slow down, pitch kept
- [x] Data rules (SPEC §13 D9): tracks hold pointers (content ids), not bytes; imports are stored once by content id; edits are non-destructive (new id); respects the data space limit; imports above the per-file limit are refused with a notice (SPEC §13 D14)

Spec: [docs/SPEC.md](../docs/SPEC.md)
