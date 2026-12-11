# T32 — Compact top bar with a single menu

Issue: #91 · Labels: `scope:mvp`, `phase:2`, `tool:core`

**Goal:** Replace the top toolbar, which takes about one third of a phone screen, with a slim bar showing the current tool name, a menu button and the language switch. The menu holds: tool selector, presets, save, settings file, hands-free (only when `window.matchMedia('(any-pointer: fine)').matches` is true; otherwise absent from the DOM), send feedback, app settings (SPEC §13 D20). Acceptance viewport: 360x740 CSS px. Out of scope: per-tool advanced panels (T34), moving controls out of tool views (T33).

**Blocked by:** none

**Blocks:** none

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [x] [RL2] Top bar is 56 px high or less
- [x] [RL2] Every action of the old toolbar is reachable in 2 taps or fewer; the language switch takes 1 tap
- [x] [RL2] Menu button and items have a touch target of at least 44x44 px
- [x] [RL2] Keyboard: Tab moves through items, Enter activates, Escape closes and returns focus to the menu button, which exposes `aria-expanded`
- [x] [RL1] With matchMedia stubbed to `(any-pointer: fine)` = true, Hands-free is present; with false, absent
- [x] [RL2] Menu labels fit without truncation in EN and FR

Spec: [docs/SPEC.md](../docs/SPEC.md)
