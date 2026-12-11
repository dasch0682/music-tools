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
    T10["T10 Theme and text size"]
    T11["T11 Feature visibility: basics and More"]
    T12["T12 Music core library"]
    T13["T13 Audio core"]
    T14["T14 Hands-free controls"]
    T27["T27 Settings versioning, migrations and history"]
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
    T25["T25 MVP QA and release"]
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
  end
  subgraph P4[Phase 4]
  end
  subgraph P5[Phase 5]
  end
  T01 --> T02
  T01 --> T03
  T02 --> T04
  T01 --> T05
  T05 --> T06
  T06 --> T07
  T02 --> T07
  T07 --> T08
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
  T03 --> T25
  T08 --> T25
  T10 --> T25
  T14 --> T25
  T16 --> T25
  T17 --> T25
  T21 --> T25
  T27 --> T25
  T17 --> L01
  T19 --> L02
  T20 --> L03
  T06 --> T27
  T07 --> T27
  T08 --> T27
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
  classDef later stroke-dasharray: 5 5
  class L01,L02,L03 later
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
| T10 Theme and text size | #9 | 0 | mvp | T06 |
| T11 Feature visibility: basics and More | #10 | 0 | mvp | T06, T02 |
| T12 Music core library | #11 | 0 | mvp | T01, T04 |
| T13 Audio core | #12 | 0 | mvp | T01 |
| T14 Hands-free controls | #13 | 0 | mvp | T06, T02 |
| T15 Tuner: Listen mode | #14 | 1 | mvp | T12, T13, T11 |
| T16 Tuner: string presets | #15 | 1 | mvp | T15 |
| T17 Tuner: Play mode | #16 | 1 | mvp | T15 |
| T18 Metronome core | #17 | 1 | mvp | T13, T11 |
| T19 Metronome: subdivisions, sounds, silent mode | #18 | 1 | mvp | T18 |
| T20 Drone | #19 | 1 | mvp | T12, T13, T11 |
| T21 Mini controls: click in Drone, drone in Metronome | #20 | 1 | mvp | T19, T20 |
| T25 MVP QA and release | #21 | 2 | mvp | T03, T08, T10, T14, T16, T17, T21, T27 |
| L01 Tuner extras | #22 | 1 | later | T17 |
| L02 Metronome extras | #23 | 1 | later | T19 |
| L03 Drone extras | #24 | 1 | later | T20 |
| T27 Settings versioning, migrations and history | #62 | 0 | mvp | T06, T07, T08 |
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
