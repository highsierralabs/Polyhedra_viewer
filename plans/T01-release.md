---
id: T01-release
title: Release
status: in-progress
depends_on: [T00]
owns: [README.md, docs/BUILD.md, docs/screenshots/**, docs/release/**, THIRD-PARTY-NOTICES.md, plans/T01-release.md]
reads: [architecture.md, AGENTS.md, ../Platonic_solids_viewer/README.md, ../Platonic_solids_viewer/docs/BUILD.md]
updated: 2026-12-12
---

# T01: Release

## 1. Purpose

The release file in place, and a README that shows the thirteen lamps to someone who has
never seen them, with a build page that says how it was built and what was and was not
checked.

## 3. Scope

`docs/release/polyhedra-viewer.html` (by `npm run release:copy` after a green gate), the
README and `docs/BUILD.md` from the skill's templates in the form of Platonic Solids
Viewer's, a lead still and two more in `docs/screenshots/` (small mode: no moving picture
asked for), the third-party notices. No licence file: one line says none has been chosen.
The two "Build cost" sections hold "Filled in at the closeout." until the orchestrator
writes them.

## 5. Plan of work

**M1.** Release file, stills from it with `scripts/shot.mjs`, looked at; README, build
page and notices; every link and picture path resolves.

## 6. Validation and acceptance

- `npm run release:check` passes; `npm run gate` passes with these files in place.
- Every picture was looked at; no line states what no check or look showed.

## 8. Progress

- [ ] M1

## 10. Decision log

## 12. Outcomes and retrospective
