# T40 — Setting labels, hints and units

Issue: #102 · Labels: `scope:mvp`, `phase:2`, `tool:core`

**Goal:** Make each setting row readable. Model: sonnet, because it is wording across many i18n files plus two small optional interface fields. Rules: (1) A visibility switch never has the same label as a value setting; the "Éléments affichés à l'écran" / "Shown on screen" section starts with "Décochez pour simplifier l'écran. C'est seulement masqué." / "Untick to simplify the screen. It is only hidden." and each switch has a short hint (mockup Accordeur.dc.html: "Nom de la note — Ex. « Fa♯ » en grand", "Cordes cibles — Seulement avec un accord de cordes"). (2) Value settings get a short hint where the label alone is unclear (e.g. microphone sensitivity: "Plus haut pour un instrument doux. Plus bas dans un lieu bruyant."). (3) Units move out of labels and sit next to the field: Hz, BPM, %, s, MB/Mo, min. (4) A setting with a single option is not listed (`isListed`); today this hides Tempérament (`core.music.temperament`, "Tempérament égal" only) in Notes et accord and in the Bourdon drawer; it comes back when a second option exists. Wording: keep the tool's own terms: "Accord de l'instrument" (not "Accord des cordes de l'accordeur"), "Cents et fréquence", "Instrument en Si♭". Interface: add optional `hintKey` and `unitKey` to `SettingDef` and optional `hintKey` to `ToolFeature` (types, stub and tests in this PR; say so in the PR body); they are not in the schema manifest, so no schema bump. This ticket may edit `src/ui/settings/*`, `src/core/settings/types.ts`, `src/core/tools/types.ts`, the settings and i18n files of `src/tools/{tuner,metronome,drone,recorder,looper}`, and the i18n files of `src/core/{music,storage,theme,wakelock}`. It does not edit hands-free labels (T42) or message texts (T44). Decisions: none new; if the owner rejects hiding single-option settings, stop and ask. Decision propagation: none needed; say so in the PR. Out of scope: sliders and 44 px (T41); glossary (T45).

**Blocked by:** T38 (#100), T39 (#101)

**Blocks:** T41 (#103)

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [ ] [RL1] No two rows of one drawer share a label; no visibility switch label equals a value setting label (test over all drawers, EN, ES, FR)
- [ ] [RL2] Tool drawers show the "Éléments affichés à l'écran" intro sentence and a hint under each switch; screenshots of the Accordeur and Métronome drawers in EN and FR at 360x740
- [ ] [RL1] No EN, ES or FR label of a listed setting contains a unit in brackets; the unit is shown next to the field for A4 (Hz), tempo (BPM), swing (%), fades (s), data limits (MB/Mo), sleep timeout (min)
- [ ] [RL1] A setting with one option is not listed; Tempérament is gone from Notes et accord and the Bourdon drawer; a test definition with two options is listed; the T36 capability test lists Tempérament as hidden while it has one option
- [ ] [RL2] Labels and hints fit without horizontal scroll at 360 px in EN and FR
- [ ] [RL1] FR texts use "Accord de l'instrument", "Cents et fréquence" and "Instrument en Si♭" where these settings or switches appear
- [ ] [RL1] No setting added, renamed, removed or reinterpreted: the settings schema snapshot test passes without a version bump

Spec: [docs/SPEC.md](../docs/SPEC.md)
