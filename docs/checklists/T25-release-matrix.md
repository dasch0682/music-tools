# Release test matrix: first release (T25)

Automated checks run in desktop Chromium only (`e2e/release.spec.ts` and the other specs in
`e2e/`): offline use, Chromium's installability check, an axe-core WCAG 2.1 A/AA scan of every
screen in light and dark, keyboard use of tabs and settings. Everything below needs real devices
and is run by hand. Write the results in a comment on issue #25 or the release PR.

Published app: <https://dasch0682.github.io/mustrain/> (GitHub Pages, deployed from `main`).

## Browsers

Fill one column per device. Note the exact versions; nothing about support is assumed.

| | Android Chrome | iOS Safari | Desktop Chrome | Desktop Firefox | Desktop Safari |
|---|---|---|---|---|---|
| Device / OS version | | | | | |
| Browser version | | | | | |

## Checks

Mark each cell `ok`, `fail` (with a note below the table) or `n/a` (with the reason).

| # | Check | Android Chrome | iOS Safari | Desktop Chrome | Desktop Firefox | Desktop Safari |
|---|---|---|---|---|---|---|
| 1 | First launch: language screens, then launch screen | | | | | |
| 2 | Install: the browser offers to install or add to home screen (note how, or that it does not) | | | | | |
| 3 | Installed app opens on its own window/screen with the app icon | | | | | |
| 4 | Offline: after one visit, turn the network off (airplane mode), reopen: every tab opens | | | | | |
| 5 | Update: after a new deploy, the "new version" prompt appears; accepting keeps settings and takes | | | | | |
| 6 | Tuner Listen: microphone permission asked; a played note shows its name, needle and cents | | | | | |
| 7 | Tuner string presets: target strings shown, detected string marked | | | | | |
| 8 | Tuner Play: the chosen note sounds | | | | | |
| 9 | Metronome: steady clicks, tap tempo, odd meter (e.g. 7/8), accents and count-in (in Advanced settings) | | | | | |
| 10 | Metronome: subdivisions, swing, click sounds; visual beat; vibration in silent mode (phones) | | | | | |
| 11 | Drone: each sound type, volume, fade in/out | | | | | |
| 12 | Mini controls: click strip in Drone, drone strip in Metronome (in Advanced settings); main play starts both | | | | | |
| 13 | Leaving a tab stops its sound | | | | | |
| 14 | Recorder: record, stop, play back with waveform and seek, speed change keeps pitch | | | | | |
| 15 | Recorder: take kept after closing and reopening; export/share the audio file | | | | | |
| 16 | Recorder: note the format of the exported file (its file extension) | | | | | |
| 17 | Looper: import an audio file and a video file; A–B loop; slow down keeps pitch | | | | | |
| 18 | Looper: "Open in looper" from a Recorder take | | | | | |
| 19 | Storage: data space shown in settings; cleanup helper opens | | | | | |
| 20 | Hands-free: keyboard shortcuts / pedal keys, big tap zone | | | | | |
| 21 | Screen stays on while a tool tab is shown; turns off after the inactivity timeout | | | | | |
| 22 | Theme light/dark/system and text size apply at once | | | | | |
| 23 | Preset: save, share by link, open the link on another device (or browser) | | | | | |
| 24 | Settings file and data backup file (Settings › Storage and backup): save, then load on another device | | | | | |
| 25 | Layout: phone portrait, tablet portrait and landscape, desktop; no sideways page scroll | | | | | |
| 26 | Hands-free on a real Android phone and an iPhone, with a Bluetooth pedal or keyboard: Mains libres is in the menu; the toggle key starts and stops the Metronome; a pedal key can be learned in the help (T42) | | | | | |

Notes on failures:

## Accessibility by hand

Automated scans find only part of the problems. Check at least once:

| # | Check | Result |
|---|---|---|
| A1 | Screen reader (TalkBack on Android, VoiceOver on iOS or macOS): launch screen, tab bar and one tool can be used; buttons are read with their names | |
| A2 | Browser zoom 200 % on desktop: nothing cut off, no sideways page scroll | |
| A3 | Largest text size setting on a phone: controls still usable | |
| A4 | Colour contrast of items axe could not decide (listed in the T25 PR): readable in light and dark | |

## Open items from earlier tickets

- T26 phone checklist (`docs/checklists/T26-phone-data-store.md`): hashing time, memory and limits
  on a real phone.
- SPEC §13 D7, L19 (#59): real share-link length limits per browser and messenger.
