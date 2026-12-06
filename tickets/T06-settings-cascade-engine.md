# T06 — Settings cascade engine

Issue: #6 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Generic app → preset → tool (→ piece later) resolution.

**Blocked by:** T05 (#5)

**Blocks:** T07 (#7), T10 (#10), T11 (#11), T14 (#14)

## Acceptance
- [ ] Typed settings registry; each setting declares allowed levels
- [ ] Resolve = most specific level set
- [ ] Set for all clears lower levels, except piece values (never cleared, SPEC §13 D3)
- [ ] All tools: app → tool memory, no preset layer
- [ ] Generic detailed settings UI (app-wide and per tool)
- [ ] Unit tests covering every rule in SPEC §5

Spec: [docs/SPEC.md](../docs/SPEC.md)
