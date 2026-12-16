# Repository governance

This repository follows the git governance baseline, version 1.1
(https://github.com/highsierralabs/Git_Governance/blob/main/BASELINE.md). Its thirteen
rules and its rules for parallel work apply as written. This page records the settings
it leaves open and anything this repository adds. A repository that runs parallel work
on task branches adds three rows: worktree location, task branch names, and whether
task branches are pushed.

| Setting | Value |
|---|---|
| Branch cycle | Direct commits on `main` |
| Who commits, and when | Only when the operator asks. (During the first build, up to tag `polyhedra-viewer-v1.0.0`, the orchestrating agent committed each finished unit at the operator's standing request; that request ended with the release.) |
| Commit unit | One finished plan milestone or task |
| Id scheme | The subject opens with what the commit belongs to: `T00: ` or `T00 M2: ` for a plan's work, `RUN: ` for the run's own files (the design, the run log, the governance files; listed in `plans/README.md`). Enforced by `commit-msg` |
| Attribution | Off |
| Tag scheme | `polyhedra-viewer-design-<n>` for the approved design and each approved revision of it; `polyhedra-viewer-vX.Y.Z` for releases. Annotated, never moved |
| Line endings | LF-normalized (`* text=auto eol=lf`) |
| Gate command | `npm run gate` (which runs `node scripts/plans-check.mjs --unowned` among its members). Before the build plan has built the gate: `node scripts/plans-check.mjs --unowned` alone |
| Who pushes, and when | Only when the operator asks, to `highsierralabs/Polyhedra_viewer`. (During the first build the orchestrator pushed to the then private remote at milestones and at the release, as the operator approved in the opening answers, 2026-12-12) |
| A push publishes | Yes, since DC-02 (2026-12-16): the repository is public under MIT, and a push to `main` republishes the site (`.github/workflows/pages.yml` copies the committed release file to https://highsierralabs.github.io/Polyhedra_viewer/ and rebuilds nothing). The hooks are kit 1.1, whose scan reads binary files too |
| Gate-then-amend | Off |
| Parallel work | Shared tree. Each plan's `owns` list is its set of paths; the orchestrator holds RUN's |

## Hooks

The hooks live in `.githooks/` and are switched on once per clone:

    git config core.hooksPath .githooks

They validate only. They never stage, write or commit.

## Additions

- Every change goes through the plan that owns its path; the design in `architecture.md`
  changes only as its "What is agreed" section says.
- The product's code starts from a copy of `highsierralabs/Platonic_solids_viewer` at its
  commit `6f1531e` (v1.1.0, MIT, the operator's own). That repository is never written to
  from here.
