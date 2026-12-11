# T33 — Essential controls visible without scrolling (metronome and tuner)

Issue: #92 · Labels: `scope:mvp`, `phase:2`, `tool:core`

**Goal:** Each tool's main view shows only its essential controls: Metronome: tempo (BPM), time signature, start/stop; Tuner: instrument selector, listen button, needle gauge. All other controls move to the per-tool advanced panel (T34), not to a shared section, including the metronome drone control (SPEC §13 D21, D22). Acceptance viewport: 360x740 CSS px, menu closed, page freshly loaded. Needs T32 for the height budget; ships in the same release as T34. Out of scope: other tools (drone, recorder, looper, etc.).

**Blocked by:** T34 (#93)

**Blocks:** none

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [x] [RL2] Metronome: tempo, time signature and start/stop are visible together with no vertical scroll; the Advanced settings entry point is visible too
- [x] [RL2] Tuner: instrument selector, listen button and needle gauge are visible together with no vertical scroll; the Advanced settings entry point is visible too
- [x] [RL2] The above holds in both EN and FR
- [x] [RL2] Main views no longer contain subdivision, swing, accents, click sound, count-in, vibration, silent mode, drone, mic sensitivity or A4 reference
- [x] [RL2] No functional regression: every removed control is reachable in the T34 panel

Spec: [docs/SPEC.md](../docs/SPEC.md)
