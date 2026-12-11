# Music Training — product spec

Repo: `dasch0682/music-tools` (formerly `dasch0682/mustrain`). App display name: **Music Training**.
This file is the source of truth for all tickets in `/tickets` and GitHub Issues.

## 1. Product principles

- The simplest toolbox for a musician on a phone, offline: **Tuner, Metronome, Drone** (D30). Every tool and its settings can be shared.
- Distraction-free. Every tool is simple to use. Basics shown; advanced features under **More**, or, in the Metronome and the Tuner, in the tool's own **Advanced settings** panel (D21).
- Features on a tool's main screen or under **More** can be hidden, in every tool, including in "All tools". Controls in a tool's Advanced settings panel are always shown (D27).
- **Local only.** No account, no server, no tracking. Everything stays on the device; only what the user chooses to share (link or file) leaves it.
- **Offline PWA.** Installable; fully usable with no network.
- Screens: phone (portrait), tablet (portrait + landscape), desktop/laptop.
- Theme: light / dark / follow system (default: follow system). Adjustable text and control size.

## 2. Vocabulary

| Term | Meaning |
|---|---|
| Tool / mode | One feature area (Tuner, Metronome…). Shown as a tab. |
| Sub-mode | A mode inside a tool (e.g. Tuner → Listen / Play). |
| Memory (preset) | Named snapshot of every tool's values, modes and the Notes and tuning values. Saved only on purpose; recalled in one tap, which copies its values into the tools; playing afterwards never changes it (D31). FR: mémoire, ES: memoria. Stored as a preset. |
| All tools | The only view (D31): every tool as a tab. Each tool remembers its last values. |
| Piece *(later)* | A piece of music. Holds content (tempos, takes, tracks, score, practice time) and optional setting overrides. |
| Active piece *(later)* | The piece currently selected; tools load and save its content. |

## 3. Navigation

- **No launch screen** (D31): the app opens on its tools with their last values.
- The tools are **bottom tabs**; the tab bar **scrolls sideways** when there are more tabs than fit.
- Top bar: one slim row (at most 56 CSS px on a phone) with the current tool's name (app name when no tool is shown), the quick language switch when several languages are enabled, and a menu button (D20). Under the name, the memory recalled last in this session (D31). The menu holds Memories (D31), hands-free help (on every device, whatever the pointer type; D28) and app settings. The settings file and settings history are not in the menu: they are in Settings › Settings file and history (D29, D30).
- Leaving a tab **stops its sound**. To combine sounds, tools offer **mini controls** (see Drone/Metronome).

## 4. Languages and note names

- Languages: English, Spanish, French.
- Text with a count has real plural forms chosen by the language's plural rules, never a "(s)" mark (D26).
- First launch: "Pick your default language" screen shown in English; the screen switches language as soon as one is tapped. Then optional "Pick additional languages".
- Enabled languages are **one ordered list** with **one default** (the cursor) that is always in the list; the list always has at least one language (D16). The first launch fills it with the default plus the picked additional languages.
- If several languages are enabled: a quick language switch is always reachable. Choosing a language there moves the default to it and keeps all the others enabled, in the same order (D16).
- The enabled languages and the default can be changed later in the settings menu: one multi-select list with a default marker (D6, D16).
- Note names follow the language by default (EN: C D E…, FR/ES: Do Ré Mi… / Do Re Mi…), overridable through the settings cascade.

## 5. Settings cascade (core rule)

- Levels: **app → preset → tool → piece** (piece level arrives with Pieces, later).
- The value used is the **most specific level that is set**.
- **Set for all** at a level overrides and **clears** the same setting at the levels below it (app clears presets and tools; preset clears its tools). Piece values are **never** cleared by Set for all (D3).
- Applies to **every setting that makes sense at several levels**: A4 reference, transposition, note naming, theme, text size, language, sound volume, feature visibility, hands-free availability, "stop on leave" behaviours, etc.
- **All tools** has no preset layer: app settings, then each tool's remembered values. Since D31 it is the only view, so values stored at preset level are a memory's contents and are never read by a tool.
- All settings are also reachable in a detailed settings menu (whole app, preset, or per tool, through each drawer's scope selector: D25), including the enabled languages (one list with the default marked, D16), with a picker (D6; no default preset since D31). Internal state (e.g. "language setup completed") is not listed.
- The settings menu is a **home** with grouped **drawers** (D23). Tools: Tuner, Metronome, Drone (all listed whatever the view; each has the tool's own settings and its "Shown on screen" switches, none for Advanced settings panel controls: D27). Common settings: Notes and tuning (A4, transposition, note names, temperament), Hands-free (keyboard, pedal, tap zone), Display (theme, text size, sleep timeout). Application: Language and startup, Settings file and history (route id `storage`), About (app version; route id `help`). Each home row summarises the current values in the current view's scope. Which setting is in which drawer is one static map (`src/ui/settings`); a test fails when a listed setting has no drawer. Route: `#/settings` (home), `#/settings/<drawer>[/<settingId>]` (`<settingId>`: T44); an unknown drawer shows the home; browser Back goes drawer → home → closed.
- **Scope selector** (D25; *no selector since D31*: with one view, a tool drawer writes All tools and a common drawer the whole app, and the selector shows only where a drawer would offer two scopes): a radiogroup at the top of each tool and common drawer, with up to 3 scopes. Tool drawers: **Whole app** (level app, scope {}: the starting value for every preset and All tools), **Preset X** (level tool, scope {preset X, tool}; only when preset X is open and holds the tool), **All tools** (level tool, scope {tool}; only in the All tools view). Common drawers (Notes and tuning, Hands-free, Display): **Whole app** (app) and **Preset X** (level preset, scope {preset X}) when a preset is open. Default: the current view's scope when offered, else Whole app. App-only settings (sleep timeout, languages, default preset, data limits) have no selector and show "Applies to the whole app". At Preset X or All tools a tool drawer also shows, as the tool's own values, the shared values that tool reads (A4, transposition, note naming for Tuner and Drone; temperament for Drone; the three hands-free switches for tools with actions); at Whole app it links to Notes and tuning or Hands-free instead. In a tool drawer at Preset X, a value stored at preset level shows "From preset X" with "Clear the preset value" and "Use here" (copies it at tool level).

## 6. Memories (presets) and sharing

- Memory = name + every tool's values and modes + the Notes and tuning values (A4, transposition, note naming, temperament) of the whole app (D31). Hands-free switches, theme, text size and language are not in it.
- "Memorize" saves the current values under a name. Recall replaces the tools' values with the memory's (hands-free switches stay) and sets its Notes and tuning values for the whole app. "Update" replaces a memory's values with the current ones. A memory can be renamed, moved up or down, deleted and shared.
- Sharing a memory: a **link** (compressed data in the URL fragment `#…`, nothing sent to a server), sent through the device's share sheet when the browser has one, else copied. A link is offered only up to **2000 characters** (D7); a memory with every value set takes about 730. No memory file export or import, no pasted link (D31): opening a link shows the preview, then "Add as a memory". Format is versioned.
- Share links belong to the **settings channel** (§7, D8): they carry the settings schema version and app version and follow the same version check (older: migrated with a notice; newer: refused unless "Load anyway, at my own risk").

## 7. Data safety

Only the settings channel is used since D30 (the data channel of D8 is gone with the Recorder and Looper). Storage: IndexedDB. Request **persistent storage** from the browser. No cloud sync, no backup reminders (not requested).

### Settings channel (small, versioned, with history)
- Contains app settings, presets (tools, modes, settings) and setting overrides for pieces (values only, referring to the piece by id).
- Travels as: share link (§6), settings file, in-app settings history.
- Carries the **settings schema version** and the app version.
  - Older file: migrated automatically step by step (renamed settings moved, new settings get their default, removed settings dropped, piece overrides mapped the same way); notice "Upgraded from vX to vY".
  - Same version: loaded as is.
  - Newer file: refused by default ("made by a newer version, update the app"), with "Load anyway, at my own risk" (unknown settings ignored, warning shown).
- Before applying anything: automatic **safety snapshot** of the current settings and presets (never data).
- The user chooses **Accept as is** (replaces the current settings; no named entry) or **Keep in history** (name + comment; a dated named entry that can be returned to; going back first takes a safety snapshot).
- Retention: the last **10** safety snapshots (oldest removed first); named entries are never removed automatically. Undo after "Accept as is" stays available until the next "Accept as is" (its new safety snapshot becomes the undo).
- Overrides pointing to a piece the app does not have: ignored, with a notice.
- **History manager**: its own interface for named entries and safety snapshots: list, edit name/comment, delete entries and safety snapshots, go back to one (after a safety snapshot). Snapshots and history are settings, not data: they are not shown in the data storage bar and not counted in the data space limit (D11).
- Merging settings: later (`scope:later`), from the same history manager.

### Where the settings file and history are reached (D29, D30)
- Settings › **Settings file and history** ("Fichier et historique des réglages") holds the settings file and the settings history. Not in the top-bar menu.

## 8. Hands-free (cascade-controlled)

- Offered on every device (D28): the menu entry, keyboard shortcuts, pedal options and the big tap zone do not depend on the pointer type, because the app cannot tell a Bluetooth pedal from a keyboard. The Hands-free drawer of the settings explains each switch; a tool's drawer has one "Hands-free" row ("Same as everywhere" / "Set for this tool") that opens the three switches at tool level.
- Keyboard shortcuts (e.g. space = play/stop, arrows = tempo).
- Bluetooth foot pedal / page turner (sends keys), mappable per tool.
- Big tap zone (tap anywhere to play/stop).
- Keep screen awake (Wake Lock) while a tool tab is open, held by the shell; released after an inactivity timeout (no touch, pointer or key input, pedal keys included; sound playing or mic listening does not count), default 10 min, minimum 1 min, app setting shown in the Display drawer of the settings as "Sleep after N min" (D24). The next input re-acquires it. The wake lock cannot be disabled (D4).
  - Uses the browser Wake Lock API with feature detection; where it is missing or refused the app runs without it. Which browsers support it is unknown (not verified); the page being hidden drops the lock and it is asked for again when visible.
- *Later:* voice commands, using on-device recognition (`SpeechRecognition.processLocally`) with language packs for EN/ES/FR. Browser support varies; needs research.

## 9. Tools — first release (`scope:mvp`)

### Tuner
- Two sub-modes: **Listen** (measure pitch from mic) and **Play** (sound a reference/target note).
- Chromatic detection, needle display, cents offset.
- String presets (guitar standard + common alternates, bass, ukulele, violin family).
- Transposition display (concert, B♭, E♭, F).
- A4 reference (e.g. 415–466 Hz), from cascade.
- Mic sensitivity / noise threshold.
- Advanced settings panel (D21): mic sensitivity and A4 reference, always shown there (D27).
- Main view (D22): instrument (string preset) selector, needle and listen button fit a 360×740 screen without scrolling.

### Metronome
- Tempo + tap tempo; time signatures incl. odd meters; accent per beat (loud/normal/soft/off).
- Subdivisions and swing; click sounds; visual beat + vibration (silent mode); count-in.
- Mini drone control strip (note + on/off).
- Advanced settings panel (D21): subdivision, swing, beat accents, click sound, count-in, vibration, silent mode and the mini drone strip, always shown there (D27).
- Main view (D22): tempo, time signature and start/stop fit a 360×740 screen without scrolling.

### Drone
- Note + octave; sound type (sine, organ, strings, reed); shared A4 + temperament from cascade; transposition-aware note picker; volume + fade in/out.
- Mini click control strip (tempo, meter, on/off).

## 10. Tools and extras — later (`scope:later`)

Each later tool lists a **core** (first set to build) then **extras**.

- **Tuner extras**: temperaments, strobe display, pitch-over-time graph, "Play then check" setting (off by default; take turns / both at once with headphones).
- **Metronome extras**: tempo trainer, gap training, polyrhythms, auto-stop, tempo bookmarks.
- **Drone extras**: fifth/chord, auto key change, (runs with metronome via mini controls already in MVP).

## 11. Build phases

| Phase | Content | Scope |
|---|---|---|
| 0 Foundation | stack, shell, PWA, i18n, storage, cascade, presets, sharing, theme, visibility, music core, audio core, hands-free | mvp |
| 1 Sound tools | tuner, metronome, drone, mini controls | mvp (+ later extras) |
| 2 Polish | top bar, advanced panels, settings drawers, release | mvp |

### Validation levels (D17)
Every acceptance item is tagged with the level at which it is validated:
- **RL1**: automated unit/component tests (Vitest).
- **RL2**: automated browser tests (Playwright e2e, real Chromium); screenshots are saved as CI artifacts and attached to the PR as evidence.
- **RL3**: human check, only for what automation cannot prove: real audio hardware or microphone, real phones, non-Chromium browsers, subjective feel.

A human is needed only for RL3. A ticket carries `review:human` only if it has RL3 items. RL1 and RL2 must pass in CI before merge. Anything user-visible (UI) has at least one RL2 test.

## 12. Labels

- `scope:mvp`, `scope:later`
- `phase:0` … `phase:5`
- `tool:core`, `tool:tuner`, `tool:metronome`, `tool:drone`
- `type:research` for tickets that must produce findings before code.

## 13. Decisions

Decision log. Each entry: id, decision, date, `Affects:`, optional `Forbidden:` (regexes that must not appear in `tickets/` or this file outside §13; checked by `tools/check-decisions.mjs` in lint).

- **D1** Front-end stack: chosen by agents in T01 with a short written justification (ADR). Outcome: Svelte 5 + TypeScript + Vite (`docs/adr/0001-stack.md`, PR #44).
- **D2** Hosting: **GitHub Pages** (decided), deployed from `main` by GitHub Actions under `/mustrain/`.
- **D3** Set for all never clears piece values; app clears presets and tools, a preset clears its own tools. 2026-12-06. Affects: §5; T06, L06; `src/core/settings` (`setForAll`). Forbidden: `clears[^.\n]*\bpieces\b`
- **D4** The screen wake lock is held by the shell while a tool tab is shown and released after an inactivity timeout (no pointer/touch/key input; sound or mic activity does not count), default 10 min, min 1, app setting `core.wakeLock.timeoutMinutes`; it cannot be disabled. 2026-12-06. Affects: §8; T14; `src/core/wakelock`, `src/core/tools` (no `setActive`). Forbidden: `while a tool is active`, `setActive`
- **D5** Follow-ups on a ticket (owner requests, review feedback, fixes) are delegated to that ticket's sub-agent on its `model:*` label; the orchestrator only labels, comments, merges and reports. 2026-12-06. Affects: AGENTS.md ("Changes after a ticket exists", "Decisions propagate").
- **D6** The default language (`core.language`), additional languages (`core.language.extra`) and the default preset (`core.defaultPreset`) are listed in the generic settings menu, with pickers: language = one of EN/ES/FR at app level, additional languages = multi-select, default preset = none or an existing preset by name. `core.language.setupDone` stays hidden. Language part refined by D16 (one list with a default marker). 2026-12-06. Affects: §3, §4, §5; T06; `src/ui/settings` (pickers), `src/core/settings` (`SettingDef.hidden` comment). Forbidden: `never listed`
- **D7** Share links: keep the 2000-character cut-off (`MAX_LINK_LENGTH`) for offering a link; longer payloads use the settings file (D8). Real browser/messenger/mail URL limits and CompressionStream/DecompressionStream support are tested in real browsers later (L19, #59), which decides the final cut-off. 2026-12-06. Affects: §6; T08, L19; `src/core/sharing` (`MAX_LINK_LENGTH`).
- **D8** Settings and data are two separate channels: settings (app settings, presets, piece overrides by id) are small, carry a settings schema version + app version, are migrated step by step (newer: refused unless "at my own risk"), are protected by safety snapshots (last 10) and a named history, and travel as link, settings file or history; data (pieces' content, takes, tracks, audio) travels only as a data backup file whose restore adds missing ids and never deletes, overwrites or changes settings (newer file: refused). Any added/renamed/removed/reinterpreted setting bumps the settings schema version with a migration step and an old-sample-file test. 2026-12-06. Affects: §6, §7; T08, T09, T25, T27, T28, L20; `src/core/sharing`, `src/core/backup`, `src/core/settings`; AGENTS.md. Forbidden: `backup to one file`, `same file moves data`
- **D9** Data is immutable and addressed by a content-derived id (same bytes stored once; edits create a new id); everything that is not clearly a setting is a pointer to data; lifecycle Used → Unused → Deleted only on user confirmation in the cleanup helper; app setting for maximum data space (at the limit: block new recordings, offer cleanup, never auto-delete); settings snapshots never contain data. 2026-12-06. Affects: §7; T05, T22, T23, T24, T25, T26, T28, T29, L06; `src/core/storage`; AGENTS.md. Forbidden: `(?<!never |not |no )auto-?delet`, `(?<!never )overwrit`
- **D10** "Unused for over a month" (cleanup helper) is counted from when the last pointer to the data was removed, not from its creation; the store records that date per data item. Counting from creation was considered (easier to explain) but its feasibility is unknown; it stays a possible later change. 2026-12-07. Affects: §7; T26, T29; `src/core/storage` (T26 API).
- **D11** Settings snapshots and history are settings, not data: they are not shown in the data storage bar and not counted in the data space limit. They have their own history manager (list, name/comment, delete entries and safety snapshots, go back) in T27; merging later (L20) starts from the same interface. 2026-12-07. Affects: §7; T27, T29, L20.
- **D12** Data space limit default: the smaller of a fixed 1 GB and 50% of the quota the browser reports (computed at app start), editable in app settings (MB; setting id owned by T26). The settings screen shows the real room left; notice at about 80% used. 1 GB / 50% / 80% are owner-approved starting values; T26 confirms them by measuring. At the limit: as D9. 2026-12-07. Affects: §7; T26, T29; `src/core/storage`.
- **D13** Content id = file size + cryptographic hashes of the file's parts (chunked, memory-bounded, background worker, never blocking the UI; no weak hash). A temporary id is assigned at once and reconciled when the final id is known (duplicate dropped and pointers re-pointed, or temporary id replaced; atomic bulk write); pointers tolerate temporary ids. T26 benchmarks plain vs chunked hashing (about 5/50/500 MB, desktop Chromium) and adds a manual phone checklist. A random id kept for good (no dedup) needs owner approval. Browser support and performance are unknown until measured. 2026-12-07. Affects: §7; T26, T22, T23, T24; `src/core/storage`.
- **D14** Recordings use the best available compression chosen by feature detection (`MediaRecorder.isTypeSupported`; candidates Opus, otherwise AAC in MP4/m4a; per-browser support unverified). New app setting: maximum size per stored file and per import, default 5 MB, editable (id owned by T26; about 5 minutes at 128 kbps as arithmetic only; bitrate is T23's choice). Behaviour when a recording reaches the limit is proposed by T23 (open question). 2026-12-07. Affects: §7, §9 (Recorder); T23, T24, T26.
- **D15** *(Superseded by D16.)* The default language is never also an additional language: when `core.language` becomes a language listed in `core.language.extra` (settings menu, quick switch, loaded settings), it is removed from that list automatically; no stale entry is kept. Same settings, same meaning: no settings schema bump. 2026-12-07. Affects: §4; T04, T06; `src/core/i18n` (`keepDefaultOutOfExtra`, `extraLanguages` comment).
- **D16** Languages are one ordered list of enabled languages (`core.language.enabled`, at least one entry) with one default, the cursor (`core.language`, unchanged), which is always a member of the list. The quick switch only moves the default to the chosen language and keeps all others enabled, in the same order. The settings menu shows one multi-select list with a default marker; the default cannot be unticked, marking an unticked language enables it. Replaces the additional-languages list (`core.language.extra`) and supersedes D15. Settings schema v9: `core.language.extra` renamed and reinterpreted as `core.language.enabled`, migrated as old default first + old additional languages in app order; settings stored on the device are migrated at start. 2026-12-07. Affects: §4, §5; T04, T06; `src/core/i18n` (`enabledLanguagesSetting`, `enabledLanguages`, `keepLanguagesConsistent`, `setDefaultLanguage`), `src/core/schema` (v9 step, `migrateStoredSettings`, `MigrationStep.adjust`), `src/ui/settings` (picker `marker`). Forbidden: `never also an additional language`, `core\.language\.extra`
- **D17** *(Level names renamed RL1–RL3 by D18; text below keeps the original names.)* Every acceptance item is validated at one of three levels: L1 = automated unit/component tests (Vitest); L2 = automated browser tests (Playwright e2e in real Chromium, screenshots saved as CI artifacts and attached to the PR as evidence); L3 = human check, only for what automation cannot prove (real audio hardware/microphone, real phones, non-Chromium browsers, subjective feel). A human is needed only for L3: a ticket gets `review:human` only if it has L3 items; L1 and L2 must pass in CI before merge; anything user-visible (UI) has at least one L2 test. 2026-12-07. Affects: §11 (Validation levels); AGENTS.md ("Doing a ticket", "Tests"); `tools/gen_tickets.py` and `tickets/` (level tag on each acceptance item of open tickets); T25, L21.
- **D18** The validation levels of D17 are renamed RL1, RL2, RL3 ("RL" = Review Level), because L01…L21 are also ticket ids and the names clash. Meaning unchanged: RL1 = unit/component tests, RL2 = automated browser tests, RL3 = human check. Level tags on acceptance items are `[RL1]`/`[RL2]`/`[RL3]`. 2026-12-07. Affects: §11 (Validation levels); AGENTS.md; `tickets/`; `tools/gen_tickets.py`; D17. Forbidden: `\[L[123]\]`, `\bL[123] (unit|browser|human)`
- **D19** In-app feedback that keeps its context, with two outputs and an agent loop on the repo side. Outputs: a pre-filled GitHub new-issue link, and a downloadable feedback file for users without a GitHub account (the owner imports it as an issue). Context sent: screen/tool, app version, language, browser, screen size, plus a settings snapshot and an optional screenshot. The settings snapshot is a settings payload only (D8) and never contains data (audio, takes, tracks, pieces' content). The screenshot is chosen by the user explicitly, never captured automatically, and goes only into the file, never into the link. The user sees exactly what will be sent before sending; no personal data is collected, nothing is stored or tracked, nothing is sent by the app itself. A link longer than the limit falls back to the file (D7). MVP: tickets T30 (feature) and T31 (loop) block T25. 2026-12-07. Affects: §1, §12, new §14; T25, T30, T31; AGENTS.md ("Feedback loop"); `docs/FEEDBACK-LOOP.md`, `src/core/feedback`.
- **D20** *(hands-free gating superseded by D28)* The top toolbar is replaced by a slim bar (current tool name, menu button, quick language switch) and a single menu holding every former toolbar action: the preset switcher, presets, backup ("save" in the request), settings file, hands-free help, send feedback and app settings. Hands-free help is in the menu only when `(any-pointer: fine)` matches; otherwise it is absent from the DOM. Hands-free behaviour and its settings are unchanged. *(menu contents changed by D29)* 2026-12-11. Affects: §3; T02, T32; `src/ui/menu`, `src/ui/shell`; `docs/checklists/T30-phone-feedback.md`. Forbidden: `Top bar: preset switcher`
- **D21** *(visibility switches removed by D27)* The Metronome and the Tuner each have their own "Advanced settings" button and panel; there is no shared advanced section. Metronome panel: subdivision, swing, beat accents, click sound, count-in, vibration, silent mode, mini drone (on/off, note). Tuner panel: microphone sensitivity, A4 reference. Bottom sheet below 900 CSS px wide, side panel from 900 px (the app's existing width breakpoint; the request's 768 px was an assumption to be aligned with it), by width only. Same settings and keys as before (A4 set in the Tuner panel is the Tuner's own value of `core.music.a4`): no settings schema bump. Other tools keep More. 2026-12-11. Affects: §1, §9; T11, T21, T33, T34; `src/ui/advanced`, `src/core/tools` (comments).
- **D22** The Metronome and Tuner main views show their essential controls (Metronome: tempo, time signature, start/stop; Tuner: instrument selector, needle gauge, listen button) and the Advanced settings button together, without vertical scrolling, at 360×740 CSS px in EN and FR; the settings listed in D21 are only in the panel. Other tools are not covered. 2026-12-11. Affects: §9; T33; `src/tools/tuner` (layout).
- **D23** The settings menu is a home with grouped drawers (Tools, Common settings, Application), driven by one static settings map (drawer → setting ids) that a test checks, with the hash route `#/settings/<drawer>[/<settingId>]`; the `<settingId>` part is implemented by T44. 2026-12-11. Affects: §5, §14; T06, T36, T44; `src/ui/settings`.
- **D24** The wake-lock timeout is shown in the Display drawer as "Sleep after N min" ("Mise en veille après N min"); D4 unchanged (minimum 1, cannot be turned off). Owner decision 2. 2026-12-11. Affects: §8; T14; `src/core/wakelock`.
- **D25** *(selector removed by D31)* Each settings drawer has a scope selector (radiogroup) with the 3 scopes of owner decision 5 (Toute l'app / Préréglage X / Tous les outils), replacing the per-menu target select. Tool drawer: Whole app → level app, scope {}; Preset X → level tool, scope {preset X, tool} (only when preset X is open and holds the tool); All tools → level tool, scope {tool} (only in the All tools view). Common drawer (Notes and tuning, Hands-free, Display): Whole app → app; Preset X → level preset, scope {preset X}. Default = the current view's scope when offered, else Whole app. App-only settings have no selector and show "Applies to the whole app" (also on the sleep row in Display). Shared music and hands-free values are editable per tool only at Preset X or All tools scope (Tuner: A4, transposition, note naming; Drone: the same plus temperament; tools with actions: the three hands-free switches); at Whole app a link opens Notes and tuning or Hands-free. A tool's own settings are no longer written at preset level (only that tool reads them: Preset X writes the tool's slot in preset X, same effect); a value stored at preset level shows "From preset X" in the tool drawer at Preset X, with "Clear the preset value" (clears the preset level) and "Use here" (writes it at tool level). Named exceptions (not shown in a tool drawer, editable at app and preset level in Notes and tuning or Hands-free): A4, transposition, note naming and temperament for Metronome, Recorder and Looper; temperament for Tuner; hands-free switches for Looper. Same settings, same meaning: no settings schema bump. 2026-12-11. Affects: §5; D23; T06, T36, T39, T42; `src/ui/settings` (`scope.ts`, `drawers.ts` `TOOL_MUSIC`/`HANDSFREE_TOOLS`, `DrawerView`, `SettingsPanel`, `SettingsScreen` props).
- **D26** Plural texts use the keys `<key>.one` / `<key>.other` (+ optional `<key>.many`) with `{count}` inside, chosen by `Intl.PluralRules` for the language; a missing form falls back to `.other`, then to `<key>`; no "(s)" plural marks in UI text. Same settings, same meaning: no settings schema bump. 2026-12-11. Affects: §4; T04, T37, T39; `src/core/i18n` (`translate`, key check); AGENTS.md ("i18n keys").
- **D27** Features shown in a tool's Advanced settings panel have no visibility switch: the panel already keeps them off the main screen (owner decision 3), so its controls are always shown; only features of a tool's main screen or of More can be hidden. Settings schema v10 removes the 7 switches (`tuner.feature.sensitivity`, `tuner.feature.reference`, `metronome.feature.accents`, `.subdivisions`, `.silent`, `.countIn`, `.sound`). 2026-12-11. Affects: §1, §5, §9; D21; T11, T33, T34; `src/core/tools`, `src/core/schema`. Forbidden: `Any feature can be [h]idden`
- **D28** The Hands-free menu entry, the keyboard shortcuts, the pedal options and the big tap zone are offered on every device: there is no pointer-type check (the app cannot tell a Bluetooth pedal from a keyboard). Supersedes the hands-free part of D20. Owner decision 1. 2026-12-11. Affects: §3, §8; T14, T32, T34; `src/ui/menu`. Forbidden: `any-[p]ointer`, `fine [p]ointer`
- **D29** Backup, settings file and settings history are reached from Settings › Stockage et sauvegarde ("Storage and backup"), in a data group (save, restore) and a settings group (settings file, history), not from the app menu; the menu keeps the preset switcher, presets, hands-free, send feedback and settings. D8 unchanged: the two channels stay separate and no entry of one group opens the other's dialog. Owner decision 4. 2026-12-11. Affects: §3, §7; D20; T09, T27, T28, T32, T43; `src/ui/menu`, `src/ui/settings`, `src/ui/storage`.
- **D30** Simplification: the app keeps only the Tuner, the Metronome and the Drone (with their mini controls), presets, sharing by link and file, and the design principles of §1, §3 and D20–D29. Removed: Recorder, Looper, shared Player, data store UI and limits, data backup, cleanup helper, in-app feedback and the feedback loop, and the later tickets L04–L21. Settings schema v11 drops the Recorder and Looper switches and the data limits. The settings drawer "Storage and backup" becomes "Settings file and history" and "Help and feedback" becomes "About". Supersedes the data channel of D8, D9–D14, D19 and the data parts of D29. GitHub Pages path is `/music-tools/`. 2026-12-11. Affects: §1, §3, §5, §7, §9–§12, former §14; all tickets; `src/core/schema` (v11), `src/core/deploy.ts`, `src/ui/settings`, `src/ui/shell`, `src/core/tools` (no `storage`, `openIn`, `onHandoff`).
- **D31** Presets become memories: one view (All tools) and no launch screen; a memory is a snapshot of every tool's values and modes plus the whole-app Notes and tuning values, recalled in one tap (tool values replaced, hands-free kept, music values set at app level) and updated on purpose; no tool choice, no duplicate, no default preset (`core.defaultPreset` removed, settings schema v12); drawers show no scope selector (tool drawers write All tools, common drawers the whole app); sharing is a link through the share sheet or copy, with no memory file and no pasted link; the settings file and history are unchanged. Owner request 2026-12-11. Affects: §2, §3, §5, §6; D6, D7, D25; T02, T07, T08, T36; `src/core/presets`, `src/ui/presets`, `src/ui/shell`, `src/ui/settings` (`scope.ts`), `src/ui/sharing`, `src/core/schema`. Forbidden: `Launch screen\*\*: choose`
