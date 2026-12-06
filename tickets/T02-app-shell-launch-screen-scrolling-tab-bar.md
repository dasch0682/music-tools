# T02 — App shell, launch screen, scrolling tab bar

Issue: #2 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Navigation frame shared by all tools.

**Blocked by:** T01 (#1)

**Blocks:** T04 (#4), T07 (#7), T11 (#11), T14 (#14)

## Acceptance
- [ ] Launch screen lists All tools + presets; optional default preset skips it
- [ ] Top bar: preset switcher, quick language switch when >1 language
- [ ] Bottom tabs scroll sideways when they overflow
- [ ] Responsive: phone portrait, tablet both orientations, desktop
- [ ] Tool plug-in contract: id, name, icon, basic/advanced features, settings schema

Spec: [docs/SPEC.md](../docs/SPEC.md)
