---
id: T01-release
title: Release
status: done
depends_on: [T00]
owns: [README.md, docs/BUILD.md, docs/screenshots/**, docs/release/**, THIRD-PARTY-NOTICES.md, LICENSE, .github/**, plans/T01-release.md]
reads: [architecture.md, AGENTS.md, ../Platonic_solids_viewer/README.md, ../Platonic_solids_viewer/docs/BUILD.md, ../Platonic_solids_viewer/plans/T09-public-release.md, ../Platonic_solids_viewer/.github/workflows/pages.yml]
updated: 2026-12-16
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

M3 (2026-12-16, DC-02) adds `LICENSE` (MIT) and `.github/workflows/pages.yml`, and turns the
README, the build page and the notices toward the public site. The product (`src/`, the
release file) does not change: the site serves v1.0.1 as released. `package.json` is T00's
(one line, the licence field, recorded in its Progress); the design, the governance files,
the hooks and the run log are RUN's.

## 5. Plan of work

**M1.** Release file, stills from it with `scripts/shot.mjs`, looked at; README, build
page and notices; every link and picture path resolves.

**M3. Public release** (the operator's approval of 2026-12-16, DC-02). `LICENSE`: the MIT
text of Platonic Solids Viewer's, the same holder. `.github/workflows/pages.yml`: Platonic
Solids Viewer's workflow with this build's file name; it copies the committed release file
to the site's index and under its own name, rebuilds nothing, and deploys only while the
repository is public. The README opens with a link to the site and keeps a link to the file;
the lead still links to the site; the licence section names MIT. The build page says where
the site is; the notices say the build is MIT. Then, on the operator's word, each step
separately: commit, push, make the repository public, switch Pages on with the workflow as
its source, run the workflow, set the repository's website field to the site.

## 6. Validation and acceptance

- `npm run release:check` passes; `npm run gate` passes with these files in place.
- Every picture was looked at; no line states what no check or look showed.
- M3: `npm run gate` and `npm run release:check` pass with the new files; the kit 1.1
  safety scan passes on every commit that will be published. After going public: the site
  answers 200 with the release file's bytes (same sha256), under the index and under its
  own name.

## 8. Progress

- [x] 2026-12-12 M1 the release file (116,138 bytes, release:check passes), six stills from it looked at (lead, four in the grid, the controls; no moving picture in small mode), README, build page, notices with the seed's MIT notice and no licence chosen. Links and picture paths checked (below).
- [x] 2026-12-13 M2 Release 1.0.1 at the operator's request: the family cards of T00 M6. Release file 120,762 bytes, release:check passes; README gains the (?) and the new size. Not redone: the screenshots (docs/screenshots/controls.jpg shows the panel without the (?)).

- [x] 2026-12-16 M3 Public release. `LICENSE`, the workflow, the README (link to the site first, the file second; the lead still links to the site; "whoever opens the same file with it" became "whoever opens it", since a link to the site now works for anyone; the licence section), the build page's site line, the notices' licence line. Gate PASSED over the tree (5 members, 35 cases, 177.5 s); release:check passes (120,762 bytes, sha256 f18c36be...1028e); the kit 1.1 scan clean on every commit published and on the new tree. On the operator's word ("Go"): committed as 4a3e56f, 7e518de, 3d4eecd and 24ff939, tagged `polyhedra-viewer-design-3`, pushed; the repository made public at 08:07:40; Pages switched on with the workflow as its source. The push's own run (49841780474) built and skipped the deploy, the push having come while the repository was private; the run started by hand (49841926716) built and deployed. At 08:08:48 the site's index and `polyhedra-viewer.html` each answered 200 with 120,762 bytes whose sha256 is the release file's, and `LICENSE` answered with the committed file's bytes. Website field set to the site.
- [x] 2026-12-16 M4 The phone report (the operator's request: "record the phone report in the repo. It was tested on a Pixel Pro 9 XL", the phone written here by its product name, Pixel 9 Pro XL). The operator's words, after the site went public: "It works well on the phone." The README's "Good to know" and the build page's "What was checked" now say so, as a report by hand with nothing measured; the tablet stays not tried. No product change.

## 10. Decision log

| Decision | Why |
|---|---|
| M3: the site serves the committed release file; nothing is rebuilt there | The file on the site is then the file that was gated, as on Platonic Solids Viewer and the operator's other single-file builds |
| M3: the README keeps a link to the file beside the site | The one-file form is a feature (offline, from disk); the site is the quicker way in |

## 12. Outcomes and retrospective

Done. The README is a showcase in Platonic Solids Viewer's form; its keys and gestures were read from src/ui/keys.js and src/input/gestures.js. The build cost sections were written by the orchestrator at the closeout. Not verified: how the README renders on GitHub (only its paths were checked).

M3: the repository is public under MIT, the README opens with the site, and the site serves the gated release file byte for byte. Not verified: the app opened from the site in a browser (only its bytes were compared), and on a phone; GitHub had not yet shown the licence in the repository's details a minute after the change. Not done, and not asked for: branch protection on `main` (switched on later the same day, at the operator's word, outside this plan).

M4: the operator's phone report is in the README and the build page. Not verified: a measured frame time on the phone; the tablet.
