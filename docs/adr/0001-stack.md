# ADR 0001 — Front-end stack

> Note (2026-12-12): since SPEC D30 the app keeps only the Tuner, the Metronome and the Drone, and the base path is `/music-tools/`. The rest of this record is kept as written.

- Status: proposed (T01, waiting for human review)
- Date: 2026-12-06

## Context

Music Training is a local-only, offline PWA (spec §1, §7) hosted on GitHub Pages under
`/mustrain/` (spec §13). It needs:

- Several independent tools (tuner, metronome, drone, recorder, looper…) shown as tabs.
- Low-latency audio work (Web Audio, AudioWorklet, microphone input). Audio timing must not
  depend on UI rendering.
- A settings cascade (app → preset → tool → piece) whose values feed many small controls.
- EN/ES/FR strings, theme, text size, feature visibility.
- Fast start on phones, small download, works offline.
- Code written mostly by AI agents, one ticket at a time, so the stack should be well known,
  strongly typed, and keep components small and readable.

## Options

### Svelte 5 (+ TypeScript, Vite)

- Compiler: components compile to plain DOM updates; no virtual DOM.
- Runes (`$state`, `$derived`, `$effect`) give fine-grained reactivity, usable in plain
  `.svelte.ts` modules too, which suits a settings store shared by every tool.
- Small runtime. Measured on this scaffold: production bundle 28.66 kB (11.61 kB gzip),
  including the Svelte runtime and a one-component app.
- Official Vite plugin, `svelte-check` for type checking templates, ESLint and Prettier
  plugins, component tests run in Vitest.
- Smaller ecosystem than React; fewer ready-made UI libraries (we do not plan to use one).

### React (+ TypeScript, Vite)

- Largest ecosystem and the most training data for agents.
- Larger runtime (React + ReactDOM) than Svelte; not measured here.
- Re-render model needs care (memoisation, refs) when UI state updates often, e.g. a tuner
  needle or metronome beat indicator; frequent state updates can cause wide re-renders.
- Hooks rules add a class of bugs agents often make (stale closures in effects around audio
  callbacks).

### Vanilla TypeScript + Web Components

- No framework runtime; standard platform APIs; no dependency upgrades to follow.
- We would write our own reactivity, templating and state wiring (settings cascade → many
  controls). That is more code, more tests and more room for inconsistent patterns across
  agent-written tickets.
- Shadow DOM complicates global theming and text-size scaling (spec §1) unless avoided.

## Decision

**Svelte 5 + TypeScript (strict) + Vite.**

Reasons, in order:

1. Small runtime and no virtual DOM fit a phone-first offline PWA and frequent visual updates
   (tuner, beat indicator) without manual optimisation.
2. Runes in `.svelte.ts` modules give one simple, typed way to share reactive state (settings
   cascade, active preset) across tools, without adding a state library.
3. Components are short and close to HTML/CSS, which keeps per-ticket diffs small and easy to
   review.
4. Audio code stays framework-free plain TypeScript (`src/core/audio`), so the UI choice does
   not affect audio timing.

React was the main alternative for its ecosystem; we do not need its ecosystem (no UI kit, no
server rendering). Vanilla Web Components would avoid a dependency but costs us a home-made
reactivity layer.

## Tooling chosen with it

| Concern | Tool |
|---|---|
| Build / dev server | Vite (`base: '/mustrain/'`) |
| Types | TypeScript `strict` (+ `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), `svelte-check` |
| Lint | ESLint (flat config) with `typescript-eslint` strict and `eslint-plugin-svelte` |
| Format | Prettier with `prettier-plugin-svelte` |
| Unit / component tests | Vitest + jsdom |
| E2E smoke | Playwright (Chromium) against `vite preview` under `/mustrain/` |
| CI | GitHub Actions: lint, unit tests, build, e2e on every PR |
| Deploy | GitHub Actions → GitHub Pages from `main` |

TypeScript is pinned to 6.0.x because `typescript-eslint` and `svelte-check` do not yet
declare support for TypeScript 7.

## Consequences

- Service-worker scope (T03) and Vite base both come from `src/core/deploy.ts`
  (`BASE_PATH = '/mustrain/'`); a unit test keeps them equal.
- Agents must use Svelte 5 runes syntax (not Svelte 4 stores / `export let`).
- Revisit if a needed library exists only for React.
