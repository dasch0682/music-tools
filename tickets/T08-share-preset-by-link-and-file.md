# T08 — Share preset by link and file

Issue: #8 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Share a preset or current configuration. Version check follows the settings channel rules (SPEC §13 D8, T27).

**Blocked by:** T07 (#7)

**Blocks:** T25 (#25), L19 (#59), T27 (#62)

## Acceptance
- [x] Compressed versioned payload in URL fragment; nothing sent to a server
- [x] Import from link with preview + confirm
- [x] Export/import file as fallback
- [x] Measure typical link length; fall back to file when too long

Spec: [docs/SPEC.md](../docs/SPEC.md)
