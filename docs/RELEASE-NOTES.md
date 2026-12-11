# Release notes

## First release (draft, T25)

Version number and release date: to be set by the owner when the release is approved
(`package.json` is still `0.0.0`).

Music Training is a simple toolbox for musicians: tuner, metronome and drone.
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

### Your settings

- A **settings file** holds settings and presets, to move them to another device. It is reached
  from Settings › Settings file and history, not from the top-bar menu.
- Settings history: a safety snapshot before any settings are loaded (last 10 kept), named
  history entries, undo, and migration of settings from older versions.
- Clearing the browser's site data erases everything stored by the app: keep a settings file.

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
