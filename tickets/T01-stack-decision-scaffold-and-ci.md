# T01 — Stack decision, scaffold and CI

Issue: #1 · Labels: `scope:mvp`, `phase:0`, `tool:core`, `type:research`

**Goal:** Pick the front-end stack; scaffold the project; deploy to GitHub Pages.

**Blocked by:** none

**Blocks:** T02 (#2), T03 (#3), T05 (#5), T12 (#12), T13 (#13), L15 (#40)

## Acceptance
- [ ] ADR in docs/adr/0001-stack.md comparing at least Svelte, React, vanilla TS + Web Components; justify choice
- [ ] TypeScript strict, Vite, lint, formatter, unit tests, e2e smoke test
- [ ] CI on PRs (lint, test, build)
- [ ] Hosting: GitHub Pages (decided). Deploy from main via GitHub Actions; Vite base and service-worker scope set for /mustrain/
- [ ] AGENTS.md with conventions: folders, i18n keys, settings registry, tests

Spec: [docs/SPEC.md](../docs/SPEC.md)
