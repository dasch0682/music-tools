# ADR 0003 — Player: speed change with pitch kept

- Status: proposed (T22)
- Date: 2026-12-07
- Code: `src/core/player/media.ts` (`applySpeed`, `keepsPitch`), `src/ui/player/Player.svelte`.

## Context

The shared Player (SPEC §9, Recorder and Looper) must slow down or speed up playback while
keeping the pitch (practice a hard passage slower, in tune). It also needs seeking and an A–B
loop, plays stored recordings (Opus or AAC, chosen per browser by T23) and imported audio or
video files (T24), and must stay small and work offline on phones.

## Options

- **Browser media element** (`HTMLMediaElement.playbackRate` with `preservesPitch`, older
  prefixed `webkitPreservesPitch` / `mozPreservesPitch`). No library, nothing to download; the
  browser decodes every format it can play, including the audio track of a video file. The
  quality of its time-stretching is the browser's and not tunable. Seeking and the loop are
  driven from the main thread (the loop is checked every animation frame and on `timeupdate`),
  so the jump at B is not sample-accurate.
- **SoundTouch (JavaScript port, e.g. `soundtouchjs`) in Web Audio.** Same quality on every
  browser, but needs the whole file decoded to PCM in memory, our own transport (seek, loop,
  position) and an `AudioWorklet` or script processor; adds a dependency and code to maintain.
- **Rubber Band (WebAssembly).** Highest-quality time-stretching, but a large WASM download, a
  GPL/commercial licence, and the same decode-everything and transport work as SoundTouch.

## Decision

Use the browser media element with `preservesPitch` (no library). `applySpeed` sets the
standard and the prefixed properties where they exist and sets both `playbackRate` and
`defaultPlaybackRate` (a new source resets the rate to the default). Speed range 0.25–2×, step
0.05 (`SPEED_MIN`, `SPEED_MAX`, `SPEED_STEP`).

Where none of the pitch properties exist, the Player still changes the speed and shows a note
that the pitch may change (`player.pitchUnknown`).

The waveform comes from decoding the file once with an `OfflineAudioContext`
(`decodeAudioData`); a file that cannot be decoded still plays, with a flat waveform. Some
recorded files report no duration to the media element; the decoded duration is used then.

## Measured / unknown

- Measured (Playwright, desktop Chromium, `e2e/player.spec.ts`): `preservesPitch` exists and is
  set, `playbackRate` 0.5 applies, a WAV decodes for the waveform, playback with the A–B loop on
  stays inside A–B.
- Not verified: Safari / iOS and Firefox support of `preservesPitch` or the prefixed names,
  quality of their time-stretching at low speeds, how far past B the loop runs before jumping
  (frame and `timeupdate` timing), decoding of video files and of each recording format. To be
  checked on real devices with T23/T24; if quality is not good enough, SoundTouch is the next
  option and only `media.ts` changes.

## Consequences

- No new dependency; the Player is a thin layer over the media element.
- Loop precision follows display frames; fine for practising a passage, not for sample-exact
  loops (a later Web Audio player could do that).
