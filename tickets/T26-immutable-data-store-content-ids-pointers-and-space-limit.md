# T26 — Immutable data store: content ids, pointers and space limit

Issue: #61 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Store data once, immutable, by content id; track pointers; enforce the space and per-file limits (SPEC §13 D9, D12, D13, D14).

**Blocked by:** T05 (#5)

**Blocks:** T22 (#22), T23 (#23), T24 (#24), T25 (#25), T28 (#63), T29 (#64)

## Acceptance
- [ ] Data (audio and other content) stored by a final content id derived from the file size plus cryptographic hashes of its parts: same bytes = same id, stored once; final ids never change (SPEC §13 D13)
- [ ] Hashing is chunked and memory-bounded, runs in a background worker and never blocks the UI; no weak hash (SPEC §13 D13)
- [ ] Temporary id assigned at once when data is stored; when the final content id is known the item is reconciled: if that id already exists the duplicate is dropped and all pointers are re-pointed to it, otherwise the temporary id is replaced by the final one; pointers are updated atomically with the storage bulk write; pointers and items tolerate temporary ids (defined precisely here). A random id kept for good (no dedup) needs owner approval (SPEC §13 D13)
- [ ] Non-destructive edits: storing edited content creates a new id; the old id is kept while anything points to it
- [ ] Pointer tracking: takes, tracks, pieces (later) and presets that point to data register their pointers; the API reports each data id as used or unused; the date the last pointer to it was removed is recorded per data item (used by T29, SPEC §13 D10)
- [ ] Nothing is deleted automatically; deletion only through an explicit, user-confirmed call that refuses used ids
- [ ] App setting for the maximum space for data (MB, id owned here): default = the smaller of 1 GB and 50% of the quota the browser reports, computed at app start; editable; the settings screen shows the real room left; a notice at about 80% used; at the limit new data writes are refused with a typed error so the UI can block recording and offer the cleanup helper, never deleting anything; settings snapshots and history are not counted (SPEC §13 D11, D12)
- [ ] App setting for the maximum size per stored file and per import (MB, id owned here), default 5 MB, editable; larger writes are refused with a typed error (SPEC §13 D14)
- [ ] Benchmark plain vs chunked hashing at about 5 MB, 50 MB and 500 MB in desktop Chromium; report timing and peak memory; confirm or propose new values for 1 GB / 50% / 80% (D12); browser support and performance stay unknown until measured
- [ ] Short manual checklist the owner can run on a real phone (hashing time, memory, limits), since phone browsers cannot be driven from CI
- [ ] Testing: thorough unit tests plus automatic Playwright browser tests of the CRUD operations, reconciliation, pointers and both limits; no human review needed
- [ ] Existing audio blobs from T05 upgraded to content ids through the browser store's layout version
- [ ] Storage API in src/core/storage updated (types, stub, tests) for T22–T24 and T29

Spec: [docs/SPEC.md](../docs/SPEC.md)
