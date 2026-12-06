# Agent rules — Music Training (`dasch0682/mustrain`)

## Scope of a session
- One ticket per sub-session. Read only: this file, the ticket file in `tickets/`, and the `docs/SPEC.md` sections the ticket touches. Do not read the whole repo or the whole spec.
- Do exactly what the ticket's acceptance list says. No extra features, no refactors outside the ticket.
- Later tickets (`scope:later`) are not worked on until every `scope:mvp` issue is closed.

## Picking a ticket
- Ready = open issue, label `scope:mvp`, every issue in its "Blocked by" line is closed, no `agent:working`, no `agent:stuck`, and no open PR already linked to it.
- Take the lowest-numbered ready issue.

## Model per ticket
- The issue's `model:*` label sets the sub-agent model: `model:opus`, `model:sonnet`, `model:haiku`.
- The runner (orchestrator) itself runs on Sonnet: it only picks, delegates, merges and reports.
- Step up on failure: Haiku fails twice → retry once with Sonnet. Sonnet fails twice → retry once with Opus. Opus fails → `agent:stuck`.
- Inside a ticket, filling ES/FR translation strings may be delegated to a Haiku sub-agent.

## Doing a ticket
1. Add label `agent:working` to the issue.
2. Branch `agent/<ticket-id>` from `main` (e.g. `agent/T05`).
3. Implement. Add tests for the acceptance items. Run lint, tests and build locally; all must pass.
4. Tick the acceptance boxes in the ticket file that are done.
5. Push and open a PR (REST: `gh api repos/dasch0682/mustrain/pulls`) with body `Closes #<n>` and a short summary.
6. If the issue has `review:human`: leave the PR open, comment "Ready for review", remove `agent:working`, and stop the whole run.
7. Otherwise: wait for PR checks (if any) to pass, squash-merge (REST `PUT .../pulls/<n>/merge` with `merge_method=squash`), delete the branch, remove `agent:working`.
8. If the ticket still fails after the step-up rule (tests can't pass, unclear spec): label `agent:stuck`, comment what blocks, remove `agent:working`, move on.

## Conventions
- GitHub GraphQL is not available: use `gh api` REST endpoints only (`gh issue create`/`gh pr create` use GraphQL and fail).
- Commit messages: `<ticket-id>: <summary>`.
- Each tool lives in its own folder; each ticket adds its own i18n key file, to avoid merge conflicts.
- All UI strings through i18n keys (EN/ES/FR). No hard-coded colours for meaning.
- Hosting: GitHub Pages under `/mustrain/` (Vite `base` and service-worker scope must match).
- Never invent facts (fingering data, frequencies of instruments, browser support). Mark unknowns in the PR.
