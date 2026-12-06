# T01 — Stack decision, scaffold and CI

Issue: #1 · Labels: `scope:mvp`, `phase:0`, `tool:core`, `type:research`

**Goal:** Pick the front-end stack; scaffold the project; deploy to GitHub Pages.

**Blocked by:** none

**Blocks:** T02 (#2), T03 (#3), T05 (#5), T12 (#12), T13 (#13), L15 (#40)

## Acceptance
- [x] ADR in docs/adr/0001-stack.md comparing at least Svelte, React, vanilla TS + Web Components; justify choice
- [x] TypeScript strict, Vite, lint, formatter, unit tests, e2e smoke test
- [x] CI on PRs (lint, test, build)
- [x] Hosting: GitHub Pages (decided). Deploy from main via GitHub Actions; Vite base and service-worker scope set for /mustrain/
- [x] AGENTS.md with conventions: folders, i18n keys, settings registry, tests
- [x] Shared interface stubs in src/core (tool contract, settings registry API, storage API, audio core API, wake-lock controller): types + in-memory stubs + tests, so later tickets can build against them

Spec: [docs/SPEC.md](../docs/SPEC.md)
