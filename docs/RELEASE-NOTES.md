# Release notes

## First release (draft, T25)

Version number and release date: to be set by the owner when the release is approved
(`package.json` is still `0.0.0`).

Music Training is a day-to-day helper for musicians: tuning, rhythm, rehearsing and practice.
It runs in the browser, installs as an app, works offline and keeps everything on the device:
no account, no server, no tracking.

### Tools

- **Tuner**
  - Listen: detects the pitch from the microphone and shows note name, needle and cents;
    sensitivity / noise threshold; A4 reference and transposition (concert, B♭, E♭, F).
  - String presets: guitar standard and common alternates, bass, ukulele, violin family; shows
    the target strings and the detected one.
  - Play: sounds a chosen note and octave.
- **Metronome**: tempo and tap tempo; time signatures including odd meters; accent per beat
  (loud, normal, soft, off); count-in; subdivisions (8ths, triplets, 16ths) and swing; click
  sounds; visual beat and vibration. Mini drone strip (note, on/off).
- **Drone**: note and octave with a transposition-aware picker; sine, organ, strings and reed
  sounds; shared A4 and temperament (equal); volume and fade in/out. Mini click strip (tempo,
  meter, on/off).
- **Recorder**: record and play back; waveform with seek; saved takes (name, date, note);
  playback speed with pitch kept; export/share the audio file; storage meter; "Open in looper".
- **Looper**: import an audio or video file (its audio is used); track list; A–B loop; slow down
  with pitch kept.

### App

- Launch screen with **All tools** and saved **presets**; tools as bottom tabs that scroll
  sideways; leaving a tab stops its sound.
- Presets: save from the current set-up, rename, duplicate, delete, reorder; default preset to
  skip the launch screen; share a preset by link (nothing is sent to a server) or by file.
- Settings cascade (app, preset, tool), with a settings home that groups one drawer per tool
  and per area (a link such as `#/settings/display` opens one; Back goes up); main-screen and **More**
  features can be shown or hidden; basics shown, the rest under **More** (Metronome and Tuner:
  in each tool's **Advanced settings** panel, always shown there).
- English, Spanish and French, with a first-launch language choice and a quick switch; note
  names follow the language (letters or solfège) and can be changed.
- Theme (light, dark, follow system) and text and control size.
- Hands-free: keyboard shortcuts, foot pedal / page turner keys, big tap zone; the screen stays
  on while a tool is shown, until the inactivity timeout ("Sleep after" in the Display settings,
  default 10 minutes).
- Offline app (PWA): installable, works with no network after the first visit, asks before
  updating to a new version.

### Your data

- Settings and data are kept apart. A **settings file** holds settings and presets; a **data
  backup file** holds takes, tracks and audio. Together they move everything to another
  device. Restoring data only adds what is missing: it never deletes, replaces or changes
  settings. Both are reached from Settings › Storage and backup, in two separate groups (your
  sounds, your settings and presets), not from the top-bar menu.
- Settings history: a safety snapshot before any settings are loaded (last 10 kept), named
  history entries, undo, and migration of settings from older versions.
- Recordings and imports are stored once by content and never deleted automatically. A data
  space limit (default: the smaller of 1 GB and half of the space the browser reports) and a
  per-file limit (default 5 MB) can be changed in the settings (Storage and backup). At the space limit, new
  recordings are blocked; a recording that reaches a limit stops and is saved, with a notice.
- Cleanup helper: lists data unused for over a month and the 10 largest files; deletes only
  what you tick and confirm, and never data that is still in use.
- Clearing the browser's site data erases everything stored by the app: keep backup files.

### Known limits

- Tested automatically in desktop Chromium only. Results on Android Chrome, iOS Safari and
  desktop Chrome, Firefox and Safari: see the release test matrix
  (`docs/checklists/T25-release-matrix.md`), filled in by hand before release.
- Recording format is chosen by what the browser supports (Opus, otherwise AAC in MP4); which
  browsers support which format is not verified yet.
- Share links longer than 2000 characters are not offered; the settings file is used instead.
  Real link limits per browser and messenger are not measured yet (L19).
- Phone measurements of hashing time, memory and storage limits (T26 checklist) are not
  reported yet.
