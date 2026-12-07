# T27 — Settings versioning, migrations and history

Issue: #62 · Labels: `scope:mvp`, `phase:0`, `tool:core`

**Goal:** Settings channel: versioned settings with migrations, safety snapshots and a named history with its own manager (SPEC §13 D8, D11).

**Blocked by:** T06 (#6), T07 (#7), T08 (#8), T09 (#9)

**Blocks:** T25 (#25), T30 (#86), L20 (#65)

## Acceptance
- [x] Every settings payload (share link, settings file, history entry) carries the settings schema version and the app version
- [x] Migration steps: renamed settings moved, new settings get their default, removed settings dropped, piece overrides mapped the same way; notice 'Upgraded from vX to vY'
- [x] Same version loads as is; a newer one is refused by default with 'Load anyway, at my own risk' (unknown settings ignored, warning shown); T08 share links use the same check
- [x] Safety snapshot of the current settings and presets before applying anything (never data); the last 10 are kept, oldest removed first
- [x] Choice 'Accept as is' (replaces current, no named entry) or 'Keep in history' (name + comment, dated named entry, never removed automatically); going back to an entry first takes a safety snapshot
- [x] Undo after 'Accept as is' stays available until the next 'Accept as is'
- [x] History manager interface: lists named entries and safety snapshots; edit name/comment, delete entries and safety snapshots, go back to one (after a safety snapshot); snapshots and history are settings, not counted in the data storage bar or the data space limit (SPEC §13 D11)
- [x] Overrides for a piece the app does not have: ignored, with a notice
- [x] Settings file split out of the T09 backup: settings and presets only, no data
- [x] CI test fails when a setting is added, renamed, removed or reinterpreted without a settings schema version bump and a migration step; each migration has a test that loads an old sample file
- [x] The first settings schema version covers every setting present when T27 merges (incl. the T26 data-space and per-file limits)

Spec: [docs/SPEC.md](../docs/SPEC.md)
