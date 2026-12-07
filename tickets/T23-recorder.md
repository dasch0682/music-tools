# T23 — Recorder

Issue: #23 · Labels: `scope:mvp`, `phase:2`, `tool:recorder`

**Goal:** Record yourself and listen back.

**Blocked by:** T22 (#22), T11 (#11), T26 (#61), T29 (#64)

**Blocks:** T25 (#25), L04 (#29), L06 (#31), L21 (#67)

## Acceptance
- [ ] Record + play
- [ ] Saved takes list (name, date, note)
- [ ] Playback speed
- [ ] Export/share audio file
- [ ] Storage meter (used / unused / free before the space limit); at the limit recording is blocked and the cleanup helper (T29) is offered
- [ ] Open in looper
- [ ] Data rules (SPEC §13 D9): takes hold pointers (content ids), not bytes; edits are non-destructive (new id); respects the data space limit
- [ ] Recording format: best available compression chosen by feature detection (`MediaRecorder.isTypeSupported`); candidates Opus where supported, AAC in MP4 (m4a) otherwise; supported types per browser are unverified and reported; bitrate chosen and documented (SPEC §13 D14)
- [ ] Per-file size limit (T26 setting, default 5 MB): propose what happens when a recording reaches it (auto-stop with notice, or refuse) as an open question in the PR (SPEC §13 D14)

Spec: [docs/SPEC.md](../docs/SPEC.md)
