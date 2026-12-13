---
id: T01-release
title: Release
status: done
depends_on: [T00]
owns: [README.md, docs/BUILD.md, docs/screenshots/**, docs/release/**, THIRD-PARTY-NOTICES.md, plans/T01-release.md]
reads: [architecture.md, AGENTS.md, ../Platonic_solids_viewer/README.md, ../Platonic_solids_viewer/docs/BUILD.md]
updated: 2026-12-13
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

- [x] 2026-12-12 M1 the release file (116,138 bytes, release:check passes), six stills from it looked at (lead, four in the grid, the controls; no moving picture in small mode), README, build page, notices with the seed's MIT notice and no licence chosen. Links and picture paths checked (below).
- [x] 2026-12-13 M2 Release 1.0.1 at the operator's request: the family cards of T00 M6. Release file 120,762 bytes, release:check passes; README gains the (?) and the new size. Not redone: the screenshots (docs/screenshots/controls.jpg shows the panel without the (?)).

## 10. Decision log

## 12. Outcomes and retrospective

Done. The README is a showcase in Platonic Solids Viewer's form; its keys and gestures were read from src/ui/keys.js and src/input/gestures.js. The build cost sections were written by the orchestrator at the closeout. Not verified: how the README renders on GitHub (only its paths were checked).
