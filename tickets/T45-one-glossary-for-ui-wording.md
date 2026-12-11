# T45 — One glossary for UI wording

Issue: #107 · Labels: `scope:mvp`, `phase:2`, `tool:core`

**Goal:** Use one word per idea in every EN, ES and FR string, and check it in CI. Model: sonnet, because some rows need judgement in three languages, the decision must be recorded with a sweep, and a wrong replacement changes meaning. Glossary agreed by the owner on 2026-12-11: the app: "app" in EN, FR and ES (owner choice 2026-12-11; today "app", "appli" and "application" are mixed); settings: EN "settings", FR "réglages", ES "configuración" (owner choice 2026-12-11; today ES mixes "configuración" and "ajustes", and SPEC §2 uses "ajuste" for preset); preset: EN "preset", FR "préréglage", ES "ajuste guardado" (as today); the Looper tool: "Looper" in EN, FR and ES (owner choice 2026-12-11; today FR "Boucle", ES "Bucle"), with phrasing adjusted around the English word where needed (e.g. FR "Ouvrir dans le Looper", ES "Abrir en el Looper"); a loop inside the Looper is EN "loop", FR "boucle", ES "bucle" (common noun); the Player's A–B feature: FR "Répéter A–B", ES "Repetir A–B" (today "Boucle A–B" / "Bucle A–B", keys `player.loop.*`), EN unchanged; A4: EN "A4", FR and ES "La4" (owner choice 2026-12-11; today "Référence A4" / "Referencia A4" in the Tuner panel, key `tuner.advanced.a4`); transposing instrument: FR "instrument en Si♭" style. Never say the Tuner's A4 is "commune à tous les outils" (D21). The glossary goes in SPEC §2 (Vocabulary) as a table with EN, ES, FR columns. A test reads every `src/**/i18n/*.json` and fails on a ruled-out variant. Apostrophes: one form per language (the one most used today). This ticket may edit any `src/**/i18n/*.json` (wording only, keys unchanged) and SPEC §2. Decisions: record SPEC §13 D30 (the SPEC §2 glossary is the reference for EN/ES/FR UI wording, checked by a test; Affects: §2; all i18n files). Decision propagation sweep: `tickets/` and `docs/` texts that quote UI strings with a ruled-out variant, `tools/gen_tickets.py`; list the swept files in the PR. Out of scope: key renames, plurals (T37), new texts.

**Blocked by:** T44 (#106)

**Blocks:** none

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [ ] [RL1] SPEC §2 has the glossary table (EN, ES, FR) with every row agreed by the owner
- [ ] [RL1] The glossary test over all i18n files fails on each ruled-out variant (one failing sample per rule) and passes on the repo
- [ ] [RL1] FR and ES name the Looper tool "Looper" in every string that names it; FR/ES Player A–B labels say "Répéter A–B" / "Repetir A–B"; FR and ES A4 say "La4" everywhere, incl. `tuner.advanced.a4`
- [ ] [RL1] ES uses one word for settings everywhere; no ES string uses "ajuste(s)" for settings
- [ ] [RL1] No FR string says "commune à tous les outils"
- [ ] [RL2] Screenshots of the settings home, the Recorder take actions and the Tuner panel in EN, ES and FR at 360x740 show the glossary words
- [ ] [RL1] Same keys in EN, ES and FR (existing key check passes); no key renamed
- [ ] [RL1] SPEC §13 D30 recorded; swept files listed in the PR under "Decision propagation"; `npm run lint` passes
- [ ] [RL1] No setting added, renamed, removed or reinterpreted: the settings schema snapshot test passes without a version bump

Spec: [docs/SPEC.md](../docs/SPEC.md)
