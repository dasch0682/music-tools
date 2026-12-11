# T39 — Override marker, "Revenir à" and "Utiliser partout" actions

Issue: #101 · Labels: `scope:mvp`, `phase:2`, `tool:core`

**Goal:** Make clear, row by row, where a value comes from and what the actions do, without jargon. Today every row shows "Valeur par défaut" or "Défini ici", and "Appliquer à tout (remplace 1 valeurs propres)" (jargon and a plural bug). Model: sonnet, because the cascade API exists (`source`, `entries`, `clear`, `setForAll`) and T36 fixes the levels; this is UI and wording around them, with D3 to respect. Rules (mockup Accordeur.dc.html): a row with a value at the drawer's current scope shows the text marker "Modifié ici" / "Changed here" (text, not colour only) and one line on what applies otherwise, e.g. "Valeur propre à l'Accordeur dans Saxophone. Sinon : 50, venant de toute l'app."; a row whose value comes from the default shows no marker; a row whose value comes from another level shows one muted line "Vient de <source>" (Toute l'app, Préréglage X, Notes et accord, Tous les outils); the preset-level case and its two actions come from T36 and keep their wording. In Notes et accord (and Mains libres), a row for which a tool has its own value in the current scope says "L'Accordeur a sa propre valeur" / "The Tuner has its own value" (one line per tool) with a link to that tool's drawer. Actions on a "Modifié ici" row: "Revenir à N (source)" clears the value at this scope (`SettingsApi.clear`); "Utiliser N partout…" asks for confirmation, then writes N at app level with `setForAll` (clears preset and tool values, never piece values, D3). The confirmation names the presets (and "Tous les outils") that lose their own value, with a plural (T37), e.g. "Utiliser 70 partout ? La valeur propre de 2 préréglages (Guitare, Violon) sera remplacée." At "Toute l'app", "Utiliser N partout…" is offered only when lower levels hold own values. Shared music values in a tool drawer say "Le modifier ici ne change que l'Accordeur" and link to Notes et accord; never "commune à tous les outils" (D21). This ticket may edit `src/ui/settings/*` (incl. its i18n; replaces `settings.setForAll`, `settings.source.*`, `settings.reset`) and the settings tests. Decisions: none new (applies D3, D21, D23). Decision propagation: none needed; say so in the PR. Out of scope: labels, hints, units (T40); control types and 44 px (T41); hands-free row (T42).

**Blocked by:** T36 (#98), T37 (#99)

**Blocks:** T40 (#102)

## Acceptance
Levels (SPEC §13 D17): RL1 unit/component test, RL2 browser test with screenshots, RL3 human check.
- [x] [RL1] Row state from the cascade: value at this scope → "Modifié ici" plus the fallback line (value and source); value from another level → "Vient de <source>"; default → no marker and no source line
- [x] [RL1] "Revenir à N (source)" shows the value and source that apply after clearing, and clears only this scope's value
- [x] [RL1] "Utiliser N partout…" then confirm: value N at app level; preset and tool values cleared; piece values kept (D3); cancel changes nothing
- [x] [RL1] The confirmation names each preset that loses its own value (and "Tous les outils" when the All tools value is cleared), with a correct plural for 1 and 2 in EN, ES and FR
- [x] [RL1] Notes et accord at "Préréglage X": with a Tuner tool-level A4 in preset X, the A4 row says "L'Accordeur a sa propre valeur" and links to the Accordeur drawer
- [x] [RL2] Accordeur drawer, preset scope, sensitivity changed: marker, fallback line, both actions and the confirmation dialog at 360x740; screenshots EN and FR
- [x] [RL2] The confirmation dialog is keyboard-usable (focus moves in, Escape cancels, focus returns to the action button)
- [x] [RL1] No EN, ES or FR string of `src/ui/settings` contains "Set for all", "Appliquer à tout", "Défini ici", "Valeur par défaut" or "commune à tous les outils"
- [x] [RL1] No setting added, renamed, removed or reinterpreted: the settings schema snapshot test passes without a version bump

Spec: [docs/SPEC.md](../docs/SPEC.md)
