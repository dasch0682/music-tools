# T02 — App shell, launch screen, scrolling tab bar

Issue: #2 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Navigation frame shared by all tools.

**Blocked by:** T01 (#1)

**Blocks:** T04 (#4), T07 (#7), T11 (#11), T14 (#14), T29 (#64), T30 (#86)

## Acceptance
- [x] Launch screen lists All tools + presets; optional default preset skips it
- [x] Top bar: tool name, menu (holds the preset switcher, SPEC §13 D20), quick language switch when >1 language
- [x] Bottom tabs scroll sideways when they overflow
- [x] Responsive: phone portrait, tablet both orientations, desktop
- [x] Tool plug-in contract: id, name, icon, basic/advanced features, settings schema

Spec: [docs/SPEC.md](../docs/SPEC.md)
