"""Generate tickets/*.md and docs/DEPENDENCIES.md from TICKETS.
Issue number = position in TICKETS (issues are created in this order), except tickets
added later, whose numbers are in ISSUE_NO."""
import json, os, re

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# (id, title, phase, tool, scope, deps, goal, acceptance list, extra_labels)
T = [
("T01","Stack decision, scaffold and CI",0,"core","mvp",[],
 "Pick the front-end stack; scaffold the project; deploy to GitHub Pages.",
 ["ADR in docs/adr/0001-stack.md comparing at least Svelte, React, vanilla TS + Web Components; justify choice","TypeScript strict, Vite, lint, formatter, unit tests, e2e smoke test","CI on PRs (lint, test, build)","Hosting: GitHub Pages (decided). Deploy from main via GitHub Actions; Vite base and service-worker scope set for /mustrain/","AGENTS.md with conventions: folders, i18n keys, settings registry, tests","Shared interface stubs in src/core (tool contract, settings registry API, storage API, audio core API, wake-lock controller): types + in-memory stubs + tests, so later tickets can build against them"],["type:research"]),
("T02","App shell, launch screen, scrolling tab bar",0,"core","mvp",["T01"],
 "Navigation frame shared by all tools.",
 ["Launch screen lists All tools + presets; optional default preset skips it","Top bar: preset switcher, quick language switch when >1 language","Bottom tabs scroll sideways when they overflow","Responsive: phone portrait, tablet both orientations, desktop","Tool plug-in contract: id, name, icon, basic/advanced features, settings schema"],[]),
("T03","Offline PWA",0,"core","mvp",["T01"],
 "Installable app that works fully offline.",
 ["Manifest, icons, service worker precaching all assets","Works with network off after first load","Update flow: new version prompt, no data loss"],[]),
("T04","i18n EN/ES/FR and first-launch language flow",0,"core","mvp",["T02"],
 "Localised UI with the agreed first-launch flow.",
 ["Pick default language screen shown in English; switches language on tap","Optional pick additional languages step","Quick switch when several languages enabled","All UI strings via keys; missing-key check in CI"],[]),
("T05","Storage layer (IndexedDB)",0,"core","mvp",["T01"],
 "Single data layer for settings, presets, takes, tracks.",
 ["Versioned schema with migrations","Request persistent storage; expose quota/usage for storage meter","Blob storage for audio","Data model reserves optional pieceId on items (Pieces later)"],[]),
("T06","Settings cascade engine",0,"core","mvp",["T05"],
 "Generic app → preset → tool (→ piece later) resolution.",
 ["Typed settings registry; each setting declares allowed levels","Resolve = most specific level set","Set for all clears lower levels, except piece values (never cleared, SPEC §13 D3)","All tools: app → tool memory, no preset layer","Generic detailed settings UI (app-wide and per tool)","Unit tests covering every rule in SPEC §5","Language, additional languages and default preset listed in the settings menu with pickers (SPEC §13 D6)"],[]),
("T07","Presets and All tools",0,"core","mvp",["T06","T02"],
 "Create, use and manage presets.",
 ["Preset = name, tools, modes, settings","Save as preset from current config, incl. All tools","Rename, duplicate, delete, reorder","Default preset setting for launch","All tools: locked tool list, per-tool last values remembered"],[]),
("T08","Share preset by link and file",0,"core","mvp",["T07"],
 "Share a preset or current configuration.",
 ["Compressed versioned payload in URL fragment; nothing sent to a server","Import from link with preview + confirm","Export/import file as fallback","Measure typical link length; fall back to file when too long"],[]),
("T09","Backup and restore",0,"core","mvp",["T05","T07"],
 "Protect local data and move devices.",
 ["Full backup to one file (incl. audio)","Restore all or chosen parts","Works to move phone → tablet","Clear warning that browser data clearing erases local data"],[]),
("T10","Theme and text size",0,"core","mvp",["T06"],
 "Light/dark/system and readable sizes.",
 ["Theme light/dark/follow system (default system), via cascade","Text and control size, via cascade","No colour-only meaning in core components"],[]),
("T11","Feature visibility: basics and More",0,"core","mvp",["T06","T02"],
 "Calm UI with everything hideable.",
 ["Each tool feature flagged basic or advanced","Advanced under More","Any feature can be hidden/shown, via cascade, also in All tools"],[]),
("T12","Music core library",0,"core","mvp",["T01","T04"],
 "Shared pitch and naming logic.",
 ["Note ↔ frequency with A4 reference","Note naming per language (letters/solfège) with override","Transposing instruments (concert, B♭, E♭, F)","Temperament hook (equal now; others later)","Unit tests"],[]),
("T13","Audio core",0,"core","mvp",["T01"],
 "One audio engine for all tools.",
 ["AudioContext lifecycle and user-gesture unlock","Mic input with permission handling","Stop sound when leaving a tab","Sample-accurate scheduling helper","Output latency estimate exposed"],[]),
("T14","Hands-free controls",0,"core","mvp",["T06","T02"],
 "Play without touching the screen.",
 ["Keyboard shortcuts per tool, listed in help","Foot pedal / page turner key mapping per tool","Big tap zone","Screen wake lock held by the shell while a tool tab is shown, released after the inactivity timeout (default 10 min, app setting `core.wakeLock.timeoutMinutes`, min 1, cannot be disabled; sound/mic activity is not input), SPEC §13 D4: connect `src/core/wakelock` to the browser Wake Lock API; verify browser support and re-acquire after the page is hidden","Availability of each control via cascade (except the wake lock, which cannot be disabled)"],[]),
("T15","Tuner: Listen mode",1,"tuner","mvp",["T12","T13","T11"],
 "Chromatic tuner from the microphone.",
 ["Pitch detection robust for wind, strings, voice; documented algorithm","Needle + note name + cents","Sensitivity / noise threshold","A4 and transposition from cascade","Basic features: note, needle; rest under More"],[]),
("T16","Tuner: string presets",1,"tuner","mvp",["T15"],
 "Instrument tunings with target strings.",
 ["Guitar standard + common alternates, bass, ukulele, violin family","Shows target strings and the detected one"],[]),
("T17","Tuner: Play mode",1,"tuner","mvp",["T15"],
 "Separate sub-mode sounding a reference note.",
 ["Pick note/octave; plays target note","Separate from Listen; no simultaneous measuring in MVP"],[]),
("T18","Metronome core",1,"metronome","mvp",["T13","T11"],
 "Accurate metronome.",
 ["Look-ahead scheduler, no drift","Tempo + tap tempo","Time signatures incl. odd meters","Accent per beat (loud/normal/soft/off)","Count-in"],[]),
("T19","Metronome: subdivisions, sounds, silent mode",1,"metronome","mvp",["T18"],
 "Richer click options.",
 ["Subdivisions (8ths, triplets, 16ths) and swing","Click sound choice","Visual beat and vibration"],[]),
("T20","Drone",1,"drone","mvp",["T12","T13","T11"],
 "Sustained reference tone.",
 ["Note + octave, transposition-aware picker","Sound types: sine, organ, strings, reed","A4 + temperament from cascade","Volume and fade in/out"],[]),
("T21","Mini controls: click in Drone, drone in Metronome",1,"drone","mvp",["T19","T20"],
 "Play drone and click together without leaving a tab.",
 ["Drone tab: mini click strip (tempo, meter, on/off)","Metronome tab: mini drone strip (note, on/off)","Main play starts both if mini is on"],["tool:metronome"]),
("T22","Shared audio player",2,"player","mvp",["T13","T05"],
 "Player component used by Recorder and Looper.",
 ["Waveform with seek","Speed change with pitch kept (document library choice)","A–B loop support","Works with stored blobs and imported files"],[]),
("T23","Recorder",2,"recorder","mvp",["T22","T11"],
 "Record yourself and listen back.",
 ["Record + play","Saved takes list (name, date, note)","Playback speed","Export/share audio file","Storage meter","Open in looper"],[]),
("T24","Looper",2,"looper","mvp",["T22","T11"],
 "Practise along with a track.",
 ["Import audio or video file (audio used)","Simple track list","A–B loop","Slow down, pitch kept"],[]),
("T25","MVP QA and release",2,"core","mvp",["T03","T08","T09","T10","T14","T16","T17","T21","T23","T24"],
 "Ship the first release.",
 ["Test matrix: Android Chrome, iOS Safari, desktop Chrome/Firefox/Safari","Offline test, install test","Basic accessibility pass","Release notes"],[]),
("L01","Tuner extras",1,"tuner","later",["T17"],
 "Advanced tuner features.",
 ["Temperaments","Strobe display","Pitch-over-time graph","Play then check setting (off by default; take turns / both with headphones)"],[]),
("L02","Metronome extras",1,"metronome","later",["T19"],
 "Training features.",
 ["Tempo trainer","Gap training","Polyrhythms","Auto-stop after bars/minutes","Tempo bookmarks"],[]),
("L03","Drone extras",1,"drone","later",["T20"],
 "Richer drone.",
 ["Fifth or chord (root+5th, major, minor)","Auto key change (cycle of fifths, chromatic, custom; every N s/bars)"],[]),
("L04","Recorder extras",2,"recorder","later",["T23","T21"],
 "Deeper review of takes.",
 ["Trim","Compare two takes A/B","Record with click/drone (headphones hint)","Pitch analysis of a take","Auto-start on sound"],[]),
("L05","Looper extras",2,"looper","later",["T24"],
 "Advanced looping.",
 ["Pitch shift, speed kept","Named markers","Speed-up per loop","Pause/count-in between loops","Track library with tags","Centre-channel reduction (quality varies)"],[]),
("L06","Pieces: active piece and piece page",3,"pieces","later",["T07","T23","T24"],
 "Link content across tools by piece.",
 ["Piece switch next to preset switch","Items stored once with pieceId; tools filter by active piece","Piece page lists items per tool with Open","Piece = last cascade layer; piece values are never cleared by Set for all (SPEC §13 D3)","Usual preset + setting switch/stay/ask (default ask)"],[]),
("L07","Practice log",3,"practice-log","later",["L06"],
 "Track practice time.",
 ["Core: session timer, auto-log time per tool, history","Extras: planned blocks, notes, goals, streaks, piece progress, export CSV/PDF"],[]),
("L08","Practice reminders (research)",3,"practice-log","later",["L07"],
 "Local notifications for an installed PWA.",
 ["Document support per browser/OS (iOS most limited)","Implement where supported; hide elsewhere"],["type:research"]),
("L09","Setlist and rehearsal planner",3,"setlist","later",["L06"],
 "Plan rehearsals and performances.",
 ["Core: ordered list from pieces, durations","Extras: entry notes, performance mode, rehearsal plan, event details, print/share"],[]),
("L10","Shared note input component",4,"core","later",["T12"],
 "One way to enter notes everywhere.",
 ["Tap on staff","Piano keyboard","Note-name buttons (naming setting)","Play on instrument (mic)"],[]),
("L11","Ear training",4,"ear","later",["L10","T13"],
 "Train the ear.",
 ["Core: intervals, chord types, name the note, scores + adaptive levels","Extras: scales/modes, melodic dictation, progressions, answer by playing, fine pitch"],[]),
("L12","Rhythm trainer",4,"rhythm","later",["T18","L10"],
 "Train timing.",
 ["Core: tap along with early/late ms, latency calibration","Extras: read + tap, rhythm dictation, echo, answer by playing (onsets), levels, scores"],[]),
("L13","Scales and chords",4,"scales","later",["L10","T12"],
 "Reference and practice.",
 ["Core: scales on staff any key (transposition-aware), hear it","Extras: chords, fretboard/keyboard, patterns within range, circle of fifths, tracker, random scale"],[]),
("L14","Score viewer",5,"score","later",["T05","T14"],
 "Read scores on screen.",
 ["Core: PDF + photos, page turns (tap/swipe/pedal)","Extras: half-page turn, two pages, annotations, crop/reorder, dark score, auto-scroll"],[]),
("L15","Fingering data research and drafts",5,"fingering","later",["T01"],
 "Draft fingering data from open-licence sources.",
 ["Instruments: flute, oboe, trumpet, trombone, violin family, guitar/bass/ukulele","Record source + licence per entry","Open data format (documented schema)","All entries flagged draft until verified"],["type:research"]),
("L16","Fingering charts",5,"fingering","later",["L15","L10"],
 "Show fingerings.",
 ["Core: look up a note; Draft label on unverified data","Extras: alternates, trills, melody + print, play → fingering, quiz, system variants, editable data"],[]),
("L17","Voice commands (research)",0,"core","later",["T14"],
 "Hands-free by voice, offline.",
 ["Evaluate on-device SpeechRecognition (processLocally) support per browser","EN/ES/FR packs","Implement behind cascade setting where supported"],["type:research"]),
("L18","Photo to notes / OMR (research)",5,"score","later",["L14"],
 "Turn a score photo into notes.",
 ["Survey offline-capable OMR options","Feasibility + size/performance report"],["type:research"]),
("L19","Share link limits and compression support (research)",0,"core","later",["T08"],
 "Check share links in real browsers and apps; settle the link cut-off.",
 ["Test opening share links of several lengths in Chrome, Firefox, Safari (desktop and mobile), a messenger and a mail client","Decide the final link cut-off (2000 characters until then, SPEC §13 D7) and set `MAX_LINK_LENGTH`","Verify CompressionStream/DecompressionStream deflate-raw support per browser and the plain-JSON fallback behaviour"],["type:research"]),
]

# Tickets added after the first batch: their issue numbers (PRs share the numbering).
ISSUE_NO = {"L19": 59}
num = {t[0]: ISSUE_NO.get(t[0], i + 1) for i, t in enumerate(T)}
os.makedirs(f"{R}/tickets", exist_ok=True)
issues = []
for t in T:
    tid, title, ph, tool, scope, deps, goal, acc, extra = t
    labels = [f"scope:{scope}", f"phase:{ph}", f"tool:{tool}"] + extra
    blocks = [x[0] for x in T if tid in x[5]]
    dep = ", ".join(f"{d} (#{num[d]})" for d in deps) or "none"
    blk = ", ".join(f"{b} (#{num[b]})" for b in blocks) or "none"
    md = (f"# {tid} — {title}\n\nIssue: #{num[tid]} · Labels: {', '.join('`'+l+'`' for l in labels)}\n\n"
          f"**Goal:** {goal}\n\n**Blocked by:** {dep}\n\n**Blocks:** {blk}\n\n## Acceptance\n"
          + "".join(f"- [ ] {a}\n" for a in acc)
          + "\nSpec: [docs/SPEC.md](../docs/SPEC.md)\n")
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    fn = f"tickets/{tid}-{slug}.md"
    open(f"{R}/{fn}", "w").write(md)
    body = (f"**Goal:** {goal}\n\n**Blocked by:** " + (", ".join(f"#{num[d]}" for d in deps) or "none")
            + "\n\n## Acceptance\n" + "".join(f"- [ ] {a}\n" for a in acc)
            + f"\nTicket file: `{fn}` · Spec: `docs/SPEC.md`")
    issues.append({"n": num[tid], "title": f"{tid} {title}", "labels": labels, "body": body})

# dependency map
lines = ["# Dependency map", "", "Arrows: blocker → blocked. Solid = `scope:mvp`, dashed boxes = `scope:later`.", "", "```mermaid", "flowchart LR"]
for ph in range(6):
    lines.append(f"  subgraph P{ph}[Phase {ph}]")
    for t in T:
        if t[2] == ph:
            lines.append(f"    {t[0]}[\"{t[0]} {t[1]}\"]")
    lines.append("  end")
for t in T:
    for d in t[5]:
        lines.append(f"  {d} --> {t[0]}")
lines.append("  classDef later stroke-dasharray: 5 5")
lines.append("  class " + ",".join(t[0] for t in T if t[4] == "later") + " later")
lines.append("```")
lines += ["", "| Ticket | Issue | Phase | Scope | Blocked by |", "|---|---|---|---|---|"]
lines += [f"| {t[0]} {t[1]} | #{num[t[0]]} | {t[2]} | {t[4]} | {', '.join(t[5]) or '—'} |" for t in T]
open(f"{R}/docs/DEPENDENCIES.md", "w").write("\n".join(lines) + "\n")
json.dump(issues, open("/home/claude/issues.json", "w"), ensure_ascii=False)
print(len(T), "tickets")
