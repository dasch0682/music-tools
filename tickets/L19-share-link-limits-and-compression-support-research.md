# L19 — Share link limits and compression support (research)

Issue: #59 · Labels: `scope:later`, `phase:0`, `tool:core`, `type:research`

**Goal:** Check share links in real browsers and apps; settle the link cut-off.

**Blocked by:** T08 (#8)

**Blocks:** none

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [ ] [RL3] Test opening share links of several lengths in Chrome, Firefox, Safari (desktop and mobile), a messenger and a mail client
- [ ] [RL1] Decide the final link cut-off (2000 characters until then, SPEC §13 D7) and set `MAX_LINK_LENGTH`
- [ ] [RL3] Verify CompressionStream/DecompressionStream deflate-raw support per browser and the plain-JSON fallback behaviour

Spec: [docs/SPEC.md](../docs/SPEC.md)
