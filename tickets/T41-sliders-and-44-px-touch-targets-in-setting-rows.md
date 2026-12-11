# T41 — Sliders and 44 px touch targets in setting rows

Issue: #103 · Labels: `scope:mvp`, `phase:2`, `tool:core`

**Goal:** Make setting rows easy to use with a finger. Model: haiku, because it is a local change in one component with measurable checks (bounding boxes, value sync); step-up rule applies. (1) Number settings whose range is 0–100 (today `tuner.sensitivity`, `drone.volume`) get a slider plus a number field that stay in sync; the unit stays next to the field (T40). (2) Every interactive element of a row (checkbox, radio, select, number field, slider, buttons, links) has a touch target of at least 44x44 px (today 40 px, `min-height: 2.5rem`). This ticket may edit `src/ui/settings/*` (components and styles) and its tests. Decisions: none. Out of scope: wording (T40, T45).

**Blocked by:** T40 (#102)

**Blocks:** T44 (#106)

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [x] [RL2] Microphone sensitivity and drone volume show a slider and a number field; changing one updates the other and the stored value; values outside 0–100 are refused as before
- [x] [RL2] Every checkbox, radio, select, number field, slider and button in the Accordeur, Métronome, Bourdon, Notes et accord, Affichage and Stockage et sauvegarde drawers is at least 44x44 px at 360x740 (bounding boxes); screenshots EN and FR
- [x] [RL2] The slider works with the keyboard (arrow keys change the value by its step) and has an accessible name equal to the setting label
- [x] [RL1] No setting added, renamed, removed or reinterpreted: the settings schema snapshot test passes without a version bump

Spec: [docs/SPEC.md](../docs/SPEC.md)
