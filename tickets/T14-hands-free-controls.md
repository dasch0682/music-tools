# T14 — Hands-free controls

Issue: #14 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Play without touching the screen.

**Blocked by:** T06 (#6), T02 (#2)

**Blocks:** T25 (#25), L14 (#39), L17 (#42)

## Acceptance
- [x] Keyboard shortcuts per tool, listed in help
- [x] Foot pedal / page turner key mapping per tool
- [x] Big tap zone
- [x] Screen wake lock held by the shell while a tool tab is shown, released after the inactivity timeout (default 10 min, app setting `core.wakeLock.timeoutMinutes`, shown in the Display drawer as "Sleep after" (SPEC §13 D24), min 1, cannot be disabled; sound/mic activity is not input), SPEC §13 D4: connect `src/core/wakelock` to the browser Wake Lock API; verify browser support and re-acquire after the page is hidden
- [x] Availability of each control via cascade (except the wake lock, which cannot be disabled)

Spec: [docs/SPEC.md](../docs/SPEC.md)
