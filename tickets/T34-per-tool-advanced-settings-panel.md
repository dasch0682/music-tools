# T34 — Per-tool advanced settings panel

Issue: #93 · Labels: `scope:mvp`, `phase:2`, `tool:core`

**Goal:** Each tool (Metronome and Tuner for now) gets an 'Advanced settings' button that opens its own panel; there is no shared advanced section (SPEC §13 D21). Narrower than 900 px: bottom sheet; 900 px or wider (the app's existing breakpoint): side panel; width only, not touch or pointer type. Acceptance viewport: 360x740 CSS px unless stated. Ships together with T33. Out of scope: other tools; the hands-free menu entry (T32).

**Blocked by:** none

**Blocks:** T33 (#92)

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [x] [RL1] Panel content: Metronome has subdivision, swing, beat accents, click sound, count-in, vibration, silent mode and drone (on/off and note); Tuner has microphone sensitivity and A4 reference
- [x] [RL2] The Advanced settings button opens the panel in 1 tap
- [x] [RL2] The panel closes via a close button, a tap on the backdrop (bottom sheet) or Escape
- [x] [RL2] Keyboard: focus moves into the panel on open, stays inside while open, and returns to the Advanced settings button on close; the panel has an accessible name
- [x] [RL2] Panel content may scroll inside the panel; the main view does not scroll because of it
- [x] [RL2] At 360 px width the panel is a bottom sheet; at 1024 px width it is a side panel
- [x] [RL2] A setting changed in the panel applies immediately; with the metronome running, the change takes effect without stopping it
- [x] [RL2] Settings persist across a page reload, using the same storage and keys as before; existing saved presets and settings files still load
- [x] [RL2] No advanced control appears in the main view, and no tool uses a shared advanced section

Spec: [docs/SPEC.md](../docs/SPEC.md)
