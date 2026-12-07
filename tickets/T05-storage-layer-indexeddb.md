# T05 — Storage layer (IndexedDB)

Issue: #5 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Single data layer for settings, presets, takes, tracks. Reworked by T26: content ids, pointers, space limit (SPEC §13 D9).

**Blocked by:** T01 (#1)

**Blocks:** T06 (#6), T09 (#9), T22 (#22), L14 (#39), T26 (#61)

## Acceptance
- [x] Versioned schema with migrations
- [x] Request persistent storage; expose quota/usage for storage meter
- [x] Blob storage for audio
- [x] Data model reserves optional pieceId on items (Pieces later)

Spec: [docs/SPEC.md](../docs/SPEC.md)
