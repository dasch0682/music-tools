# Dependency map

Arrows: blocker → blocked. Solid = `scope:mvp`, dashed boxes = `scope:later`.

```mermaid
flowchart LR
  subgraph P0[Phase 0]
    T01["T01 Stack decision, scaffold and CI"]
    T02["T02 App shell, launch screen, scrolling tab bar"]
    T03["T03 Offline PWA"]
    T04["T04 i18n EN/ES/FR and first-launch language flow"]
    T05["T05 Storage layer (IndexedDB)"]
    T06["T06 Settings cascade engine"]
    T07["T07 Presets and All tools"]
    T08["T08 Share preset by link and file"]
    T09["T09 Backup and restore"]
    T10["T10 Theme and text size"]
    T11["T11 Feature visibility: basics and More"]
    T12["T12 Music core library"]
    T13["T13 Audio core"]
    T14["T14 Hands-free controls"]
    L17["L17 Voice commands (research)"]
    L19["L19 Share link limits and compression support (research)"]
    T26["T26 Immutable data store: content ids, pointers and space limit"]
    T27["T27 Settings versioning, migrations and history"]
    T28["T28 Data backup file and add-only restore"]
    T29["T29 Cleanup helper"]
    L20["L20 Settings merge"]
    L21["L21 Automated browser audio tests"]
  end
  subgraph P1[Phase 1]
    T15["T15 Tuner: Listen mode"]
    T16["T16 Tuner: string presets"]
    T17["T17 Tuner: Play mode"]
    T18["T18 Metronome core"]
    T19["T19 Metronome: subdivisions, sounds, silent mode"]
    T20["T20 Drone"]
    T21["T21 Mini controls: click in Drone, drone in Metronome"]
    L01["L01 Tuner extras"]
    L02["L02 Metronome extras"]
    L03["L03 Drone extras"]
  end
  subgraph P2[Phase 2]
    T22["T22 Shared audio player"]
    T23["T23 Recorder"]
    T24["T24 Looper"]
    T25["T25 MVP QA and release"]
    L04["L04 Recorder extras"]
    L05["L05 Looper extras"]
    T30["T30 In-app feedback with context"]
    T31["T31 Feedback loop: triage and fix"]
    T32["T32 Compact top bar with a single menu"]
    T33["T33 Essential controls visible without scrolling (metronome and tuner)"]
    T34["T34 Per-tool advanced settings panel"]
    T35["T35 Settings home, drawers and drawer route"]
    T36["T36 Scope selector in settings drawers"]
    T37["T37 Plural forms in translations"]
    T38["T38 Remove visibility switches of Advanced-panel controls"]
    T39["T39 Override marker, "Revenir à" and "Utiliser partout" actions"]
    T40["T40 Setting labels, hints and units"]
    T41["T41 Sliders and 44 px touch targets in setting rows"]
    T42["T42 Hands-free on every device"]
    T43["T43 Storage and backup drawer"]
    T44["T44 Direct links from messages to settings"]
    T45["T45 One glossary for UI wording"]
  end
  subgraph P3[Phase 3]
    L06["L06 Pieces: active piece and piece page"]
    L07["L07 Practice log"]
    L08["L08 Practice reminders (research)"]
    L09["L09 Setlist and rehearsal planner"]
  end
  subgraph P4[Phase 4]
    L10["L10 Shared note input component"]
    L11["L11 Ear training"]
    L12["L12 Rhythm trainer"]
    L13["L13 Scales and chords"]
  end
  subgraph P5[Phase 5]
    L14["L14 Score viewer"]
    L15["L15 Fingering data research and drafts"]
    L16["L16 Fingering charts"]
    L18["L18 Photo to notes / OMR (research)"]
  end
  T01 --> T02
  T01 --> T03
  T02 --> T04
  T01 --> T05
  T05 --> T06
  T06 --> T07
  T02 --> T07
  T07 --> T08
  T05 --> T09
  T07 --> T09
  T06 --> T10
  T06 --> T11
  T02 --> T11
  T01 --> T12
  T04 --> T12
  T01 --> T13
  T06 --> T14
  T02 --> T14
  T12 --> T15
  T13 --> T15
  T11 --> T15
  T15 --> T16
  T15 --> T17
  T13 --> T18
  T11 --> T18
  T18 --> T19
  T12 --> T20
  T13 --> T20
  T11 --> T20
  T19 --> T21
  T20 --> T21
  T13 --> T22
  T05 --> T22
  T26 --> T22
  T22 --> T23
  T11 --> T23
  T26 --> T23
  T29 --> T23
  T22 --> T24
  T11 --> T24
  T26 --> T24
  T03 --> T25
  T08 --> T25
  T09 --> T25
  T10 --> T25
  T14 --> T25
  T16 --> T25
  T17 --> T25
  T21 --> T25
  T23 --> T25
  T24 --> T25
  T26 --> T25
  T27 --> T25
  T28 --> T25
  T29 --> T25
  T30 --> T25
  T31 --> T25
  T17 --> L01
  T19 --> L02
  T20 --> L03
  T23 --> L04
  T21 --> L04
  T24 --> L05
  T07 --> L06
  T23 --> L06
  T24 --> L06
  L06 --> L07
  L07 --> L08
  L06 --> L09
  T12 --> L10
  L10 --> L11
  T13 --> L11
  T18 --> L12
  L10 --> L12
  L10 --> L13
  T12 --> L13
  T05 --> L14
  T14 --> L14
  T01 --> L15
  L15 --> L16
  L10 --> L16
  T14 --> L17
  L14 --> L18
  T08 --> L19
  T05 --> T26
  T06 --> T27
  T07 --> T27
  T08 --> T27
  T09 --> T27
  T26 --> T28
  T09 --> T28
  T26 --> T29
  T02 --> T29
  T04 --> T29
  T02 --> T30
  T04 --> T30
  T27 --> T30
  T30 --> T31
  T34 --> T33
  T35 --> T36
  T36 --> T39
  T37 --> T39
  T38 --> T40
  T39 --> T40
  T40 --> T41
  T36 --> T42
  T35 --> T43
  T42 --> T43
  T41 --> T44
  T43 --> T44
  T44 --> T45
  T27 --> L20
  T13 --> L21
  T23 --> L21
  classDef later stroke-dasharray: 5 5
  class L01,L02,L03,L04,L05,L06,L07,L08,L09,L10,L11,L12,L13,L14,L15,L16,L17,L18,L19,L20,L21 later
```

| Ticket | Issue | Phase | Scope | Blocked by |
|---|---|---|---|---|
| T01 Stack decision, scaffold and CI | #1 | 0 | mvp | — |
| T02 App shell, launch screen, scrolling tab bar | #2 | 0 | mvp | T01 |
| T03 Offline PWA | #3 | 0 | mvp | T01 |
| T04 i18n EN/ES/FR and first-launch language flow | #4 | 0 | mvp | T02 |
| T05 Storage layer (IndexedDB) | #5 | 0 | mvp | T01 |
| T06 Settings cascade engine | #6 | 0 | mvp | T05 |
| T07 Presets and All tools | #7 | 0 | mvp | T06, T02 |
| T08 Share preset by link and file | #8 | 0 | mvp | T07 |
| T09 Backup and restore | #9 | 0 | mvp | T05, T07 |
| T10 Theme and text size | #10 | 0 | mvp | T06 |
| T11 Feature visibility: basics and More | #11 | 0 | mvp | T06, T02 |
| T12 Music core library | #12 | 0 | mvp | T01, T04 |
| T13 Audio core | #13 | 0 | mvp | T01 |
| T14 Hands-free controls | #14 | 0 | mvp | T06, T02 |
| T15 Tuner: Listen mode | #15 | 1 | mvp | T12, T13, T11 |
| T16 Tuner: string presets | #16 | 1 | mvp | T15 |
| T17 Tuner: Play mode | #17 | 1 | mvp | T15 |
| T18 Metronome core | #18 | 1 | mvp | T13, T11 |
| T19 Metronome: subdivisions, sounds, silent mode | #19 | 1 | mvp | T18 |
| T20 Drone | #20 | 1 | mvp | T12, T13, T11 |
| T21 Mini controls: click in Drone, drone in Metronome | #21 | 1 | mvp | T19, T20 |
| T22 Shared audio player | #22 | 2 | mvp | T13, T05, T26 |
| T23 Recorder | #23 | 2 | mvp | T22, T11, T26, T29 |
| T24 Looper | #24 | 2 | mvp | T22, T11, T26 |
| T25 MVP QA and release | #25 | 2 | mvp | T03, T08, T09, T10, T14, T16, T17, T21, T23, T24, T26, T27, T28, T29, T30, T31 |
| L01 Tuner extras | #26 | 1 | later | T17 |
| L02 Metronome extras | #27 | 1 | later | T19 |
| L03 Drone extras | #28 | 1 | later | T20 |
| L04 Recorder extras | #29 | 2 | later | T23, T21 |
| L05 Looper extras | #30 | 2 | later | T24 |
| L06 Pieces: active piece and piece page | #31 | 3 | later | T07, T23, T24 |
| L07 Practice log | #32 | 3 | later | L06 |
| L08 Practice reminders (research) | #33 | 3 | later | L07 |
| L09 Setlist and rehearsal planner | #34 | 3 | later | L06 |
| L10 Shared note input component | #35 | 4 | later | T12 |
| L11 Ear training | #36 | 4 | later | L10, T13 |
| L12 Rhythm trainer | #37 | 4 | later | T18, L10 |
| L13 Scales and chords | #38 | 4 | later | L10, T12 |
| L14 Score viewer | #39 | 5 | later | T05, T14 |
| L15 Fingering data research and drafts | #40 | 5 | later | T01 |
| L16 Fingering charts | #41 | 5 | later | L15, L10 |
| L17 Voice commands (research) | #42 | 0 | later | T14 |
| L18 Photo to notes / OMR (research) | #43 | 5 | later | L14 |
| L19 Share link limits and compression support (research) | #59 | 0 | later | T08 |
| T26 Immutable data store: content ids, pointers and space limit | #61 | 0 | mvp | T05 |
| T27 Settings versioning, migrations and history | #62 | 0 | mvp | T06, T07, T08, T09 |
| T28 Data backup file and add-only restore | #63 | 0 | mvp | T26, T09 |
| T29 Cleanup helper | #64 | 0 | mvp | T26, T02, T04 |
| T30 In-app feedback with context | #86 | 2 | mvp | T02, T04, T27 |
| T31 Feedback loop: triage and fix | #87 | 2 | mvp | T30 |
| T32 Compact top bar with a single menu | #91 | 2 | mvp | — |
| T33 Essential controls visible without scrolling (metronome and tuner) | #92 | 2 | mvp | T34 |
| T34 Per-tool advanced settings panel | #93 | 2 | mvp | — |
| T35 Settings home, drawers and drawer route | #97 | 2 | mvp | — |
| T36 Scope selector in settings drawers | #98 | 2 | mvp | T35 |
| T37 Plural forms in translations | #99 | 2 | mvp | — |
| T38 Remove visibility switches of Advanced-panel controls | #100 | 2 | mvp | — |
| T39 Override marker, "Revenir à" and "Utiliser partout" actions | #101 | 2 | mvp | T36, T37 |
| T40 Setting labels, hints and units | #102 | 2 | mvp | T38, T39 |
| T41 Sliders and 44 px touch targets in setting rows | #103 | 2 | mvp | T40 |
| T42 Hands-free on every device | #104 | 2 | mvp | T36 |
| T43 Storage and backup drawer | #105 | 2 | mvp | T35, T42 |
| T44 Direct links from messages to settings | #106 | 2 | mvp | T41, T43 |
| T45 One glossary for UI wording | #107 | 2 | mvp | T44 |
| L20 Settings merge | #65 | 0 | later | T27 |
| L21 Automated browser audio tests | #67 | 0 | later | T13, T23 |
