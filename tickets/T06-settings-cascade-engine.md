# T06 — Settings cascade engine

Issue: #6 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Generic app → preset → tool (→ piece later) resolution.

**Blocked by:** T05 (#5)

**Blocks:** T07 (#7), T10 (#10), T11 (#11), T14 (#14), T27 (#62)

## Acceptance
- [x] Typed settings registry; each setting declares allowed levels
- [x] Resolve = most specific level set
- [x] Set for all clears lower levels, except piece values (never cleared, SPEC §13 D3)
- [x] All tools: app → tool memory, no preset layer
- [x] Generic detailed settings UI (app-wide and per tool; since T35 a home with drawers, SPEC §13 D23)
- [x] Unit tests covering every rule in SPEC §5
- [x] Languages (one enabled list with the default marked) and default preset listed in the settings menu with pickers (SPEC §13 D6, D16)

Spec: [docs/SPEC.md](../docs/SPEC.md)
