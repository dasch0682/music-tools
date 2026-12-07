# L20 — Settings merge

Issue: #65 · Labels: `scope:later`, `phase:0`, `tool:core`

**Goal:** Merge imported settings, or a history entry, into the current ones instead of replacing them, from the settings history manager (T27; SPEC §7, §13 D11).

**Blocked by:** T27 (#62)

**Blocks:** none

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [ ] [RL2] 'Merge' option in the history manager (T27), next to 'Accept as is' / 'Keep in history'
- [ ] [RL2] Shows differences per setting and preset; the user picks per item
- [ ] [RL1] Safety snapshot before merging, as for any settings import

Spec: [docs/SPEC.md](../docs/SPEC.md)
