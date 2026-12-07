# L21 — Automated browser audio tests

Issue: #67 · Labels: `scope:later`, `phase:0`, `tool:core`

**Goal:** Test the mic, recording and audio scheduling automatically in a real browser.

**Blocked by:** T13 (#13), T23 (#23)

**Blocks:** none

## Acceptance
- [ ] Playwright Chromium project with fake media flags (--use-fake-ui-for-media-stream, --use-fake-device-for-media-stream, --use-file-for-fake-audio-capture, --autoplay-policy); flag behaviour to verify
- [ ] Automated tests of mic permission and the recording flow (record, save take, play back) using a known audio file
- [ ] Deterministic scheduling tests of src/core/audio (T13) with OfflineAudioContext
- [ ] Real audible and hardware latency checks stay manual; checklist documented

Spec: [docs/SPEC.md](../docs/SPEC.md)
