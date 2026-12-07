# L21 — Automated browser audio tests

Issue: #67 · Labels: `scope:later`, `phase:0`, `tool:core`

**Goal:** Test the mic, recording and audio scheduling automatically in a real browser.

**Blocked by:** T13 (#13), T23 (#23)

**Blocks:** none

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [ ] [RL2] Playwright Chromium project with fake media flags (--use-fake-ui-for-media-stream, --use-fake-device-for-media-stream, --use-file-for-fake-audio-capture, --autoplay-policy); flag behaviour to verify
- [ ] [RL2] Automated tests of mic permission and the recording flow (record, save take, play back) using a known audio file
- [ ] [RL1] Deterministic scheduling tests of src/core/audio (T13) with OfflineAudioContext
- [ ] [RL3] Real audible and hardware latency checks stay manual; checklist documented

Spec: [docs/SPEC.md](../docs/SPEC.md)
