# T26 — Immutable data store: content ids, pointers and space limit

Issue: #61 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Store data once, immutable, by content id; track pointers; enforce a space limit (SPEC §13 D9).

**Blocked by:** T05 (#5)

**Blocks:** T22 (#22), T23 (#23), T24 (#24), T25 (#25), T28 (#63), T29 (#64)

## Acceptance
- [ ] Data (audio and other content) stored by an id derived from its bytes: same bytes = same id, stored once; ids never change
- [ ] Non-destructive edits: storing edited content creates a new id; the old id is kept while anything points to it
- [ ] Pointer tracking: takes, tracks, pieces (later) and presets that point to data register their pointers; the API reports each data id as used or unused; the date the last pointer to it was removed is recorded per data item (used by T29, SPEC §13 D10)
- [ ] Nothing is deleted automatically; deletion only through an explicit, user-confirmed call that refuses used ids
- [ ] App setting for the maximum space for data (propose a default, mark it as an open question in the PR); at the limit new data writes are refused with a typed error so the UI can block recording and offer the cleanup helper; settings snapshots and history are not counted (SPEC §13 D11)
- [ ] Hashing algorithm documented; hashing cost for large files measured in a test and reported (unknown until then)
- [ ] Existing audio blobs from T05 upgraded to content ids through the browser store's layout version
- [ ] Storage API in src/core/storage updated (types, stub, tests) for T22–T24 and T29

Spec: [docs/SPEC.md](../docs/SPEC.md)
