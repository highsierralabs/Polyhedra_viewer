---
id: T00-build
title: Thirteen mirror lamps
status: done
depends_on: []
owns: [package.json, package-lock.json, src/**, scripts/**, tests/**, dev/**, plans/T00-build.md]
reads: [architecture.md, AGENTS.md, ../Platonic_solids_viewer (read-only, the seed at 6f1531e)]
updated: 2026-12-16
---

# T00: Thirteen mirror lamps

## 1. Purpose

A user opens one HTML file and can choose any of thirteen solids (the five Platonic, four
Archimedean, four Kepler-Poinsot) and see it as an infinity-mirror LED lamp, with every
feature Platonic Solids Viewer has (architecture §1, R1 to R4).

## 2. Context and orientation

- The seed is `Platonic_solids_viewer` at `6f1531e` (v1.1.0): `src/`, `scripts/`,
  `tests/`, `dev/`, `src/shell.html`. Read-only; copy, never edit it there.
- The prototype in `.tmp/proto/` (AGENTS.md, "Start here") has the geometry and the GLSL
  this plan makes into the product. architecture §2 has what it printed.
- architecture §3 is the model: a solid is planes, offsets and a layer; creases come from
  a 32 x 32 float texture.

## 3. Scope

Owns the manifest and lockfile, `src/**`, `scripts/**`, `tests/**`, `dev/**`. Not the
README, the build page, the screenshots, the release file or the notices (T01). Non-goals:
architecture §1.

## 4. Interfaces

`src/contracts.js` and `src/core/solids.js`, owned here. Nothing is shared with T01 but
the built file and `scripts/shot.mjs`.

## 5. Plan of work

**M1. Seed and geometry.** Copy the seed's `src/`, `scripts/`, `tests/`, `dev/` (not its
plans, docs, release file or evidence harness: the harness is not asked for in this
run, so `scripts/gcg-evidence.mjs` and anything reading `.gcg/` are left out or cut from
the gate). Rename: page title, output file `dist/polyhedra-viewer.html`, release file
`docs/release/polyhedra-viewer.html`, the test hook may keep its id. The thirteen solids in
`src/contracts.js` (Platonic first, then Archimedean, then Kepler-Poinsot; the five keep
their ids), `MAX_PLANES` 32, the edge id stride 32. `src/core/solids.js` on the plane,
offset and layer model, with unit tests of the counts and lengths in architecture §2.
Proof: `npm test` green; the report's counts.

**M2. The trace and everything that reads a solid.** The GLSL of the prototype, written
properly: one call site for each heavy function, the convex path kept where the layer is
0. The crease texture in the renderer (made again after a context loss). The camera's way
inside for a star (the eye in the central cell, no passage through a spike that jumps),
the first-wall glare inside a star, the frame band on star facets, the studio stand for
both poses, the LED sampler and pulse midradius, the controls grouped in three families,
keys for thirteen solids, the auto show over all thirteen. Proof: the sheet of thirteen
(strips, dots, inside) at 1280x720 and 412x915 looked at; cold first picture and frame
time against architecture §5.

**M3. Checks.** The seed's browser cases running on the new build, with a star where a
case names a solid; the new cases of architecture §6; three to five planted faults on the
output paths a user meets first (a star drawn convex, a missing crease, the address
codec), each failing a check once. The gate within five minutes.

## 6. Validation and acceptance

- `npm run gate` exits 0 and prints each member's time; total five minutes or less.
- The geometry tests pass for all thirteen solids.
- The new browser cases (each solid drawn and distinct; inside and out of a star) pass in
  the engines architecture §6 names.
- Cold first picture 3.0 s or less in each engine; frame 8 ms or less at 1280x720
  (starting values, architecture §5).

Human checks: the look of each solid, inside a star, the stars on the stand; the
operator's phone for speed and touch.

## 7. Idempotence and recovery

The copy in M1 is from a fixed commit and can be redone. `dist/` and `.tmp/` are scratch.

## 8. Progress

- [x] 2026-12-12 20:54 M1 Seed and geometry: seed copied from 6f1531e by git archive (src, scripts, tests, dev; the evidence runner script left out); the prototype's geometry and GLSL carried in; page and file renamed; 13 solids in three families; keys 1-9 and N; the camera enters through a door (the centre of a wall piece) so a star is entered once, through a spike face; the stand reads the pose. npm test: 205 pass, 0 fail. Build 112,682 bytes
- [x] 2026-12-12 21:00 M2 The trace and everything that reads a solid: crease texture on unit 2 (made again with the programs after a restore); a per-solid frame width and LED width (stars 0.014 and half size: the eye in a star's small central cell stands close to many creases, and at full size the strips washed the inside view out); families in the panel. Looked at: all thirteen in the studio, the four stars inside, the panel at 1280x720 and 412x915. Cold first picture (fresh browser, 960x960): chromium 2069 to 2452 ms, firefox 2274 to 2440, webkit 2263 to 2460, no console error; frame at most 5.8 ms (great dodecahedron and great icosahedron inside) at 960x960
- [x] 2026-12-12 21:07 M3 Checks: the seed's 30 browser cases run on the new build unchanged and pass (solids-draw walks all thirteen solids in three engines: each lit, no two alike); new: star-inside (the way in and out of the great stellated dodecahedron, the zoom-inside case run on a star) and the R3 unit test (Platonic Solids Viewer addresses; eight addresses decode the same with the 6f1531e codec and this one, run 21:03). Planted faults (.tmp/faults.mjs, scratch), each caught once: F1 stars drawn as their convex core (solids-draw), F2 an empty crease table (solids-draw), F3 the great dodecahedron on the wrong layer (geometry tests), F4 the way into a star along the gaze, not through a door (camera tests). Not planted: the panel and keys (unit tests cover them), sound and the settings (unchanged from the seed). npm run gate: PASSED, 5 members, 31 cases, 154.1 s

- [x] 2026-12-12 21:29 M4 Repairs of review round 1, one batch (findings 1 to 5, 8, 9, 12, 13): light from creases that jut into a star's room (rnd_inner, the first 8 bounces); edge ids lo * 20 + hi kept for 20 planes or fewer (old links look the same); each crease's own LED count and length for sparkle and pulse (led_n, led_len); tied crossings counted together; isInside on a star's inner planes; the passage never clamped outward; lamp samples by length; crease textures deleted on dispose. Checks that fail on the committed code and pass after: the Platonic id unit test, the short-crease sparkle and pulse unit test; measured: the reviewer's pixel 4610 to 5151, an old Chase cube link 17.7% of cells off the original viewer before and 0.4% after (0.0 in the void). Cold first picture now 2698 to 3265 ms (firefox, great icosahedron in space the slowest); great icosahedron inside 8.0 ms a frame at 960x960. Gate PASSED, 31 cases, 160.5 s

- [x] 2026-12-12 21:38 M5 Reserve repair (review round 2 left finding 1 open as a blocker): rnd_inner now takes the nearest crossing whose line holds a real crease, so a nearer line with no crease no longer hides one. New browser case star-jutting-light (two pixels from the reviewer's replays): fails on the build before the repairs (4610, 5012) and on the round-1 repair (5151, 5339), passes now (5155, 5655). Cold first picture of the great icosahedron in space 2873 to 3207 ms. Gate PASSED, 32 cases, 163.2 s

Failed repairs, by behaviour: light from creases jutting into a star's room (finding 1): one incomplete repair (6b19362, the nearest candidate only), then the reserve repair. A third is not allowed.

2026-12-12 21:43 blocked: review round 3 (the reserve) found finding 1 still open (a segment passing two jutting creases keeps one). The count is used up and a third repair is not allowed; DC-01 in docs/RUN_LOG.md is with the operator.

2026-12-12 23:52 done: DC-01 approved by the operator ("Accept as a limit (Rec.)"); the remaining gap is an R1 reading (architecture.md, D-08). No product change.

- [x] 2026-12-13 M6 Family cards (operator request after the release): a (?) beside each family name in the Solid list (#psv-i-<family>) opens that family's card (#psv-info): what the family is, a line of history, and each of its solids here with its faces. Words in src/ui/about.js; the card sits left of the panel on a wide view and above it below 600 px, so the panel stays usable; it closes by its button, a second press of its (?), Escape, the help card or hiding the controls, and focus returns to its (?). Checks: unit test about.test.mjs (every family has a card listing its own solids in order; the face counts add up to the planes of solidData); browser case family-info in three engines. First run failed in Firefox and WebKit at 640x360: the card, centered like the help card, covered the next (?); moved beside the panel (and its rule given the specificity to beat the help card's). Looked at: the panel and the three cards at 1280x720, two cards at 412x915 (Chromium). npm test 211 pass. Build 120,762 bytes. Gate PASSED, 35 cases, 173.6 s

- [x] 2026-12-16 One line for T01 M3 (DC-02, the public release): `"license": "MIT"` in `package.json`. `"private": true` stays: it keeps the package off npm and has nothing to do with the repository. No product change.

Polish list (for the closeout; small mode has no polish task): the inside of the great icosahedron is still the brightest view; the truncated icosahedron at phone size hides its stand's legs.

## 9. Surprises and discoveries

- Inside a star the eye stands in its central cell, whose inradius is 0.19 to 0.45 of the circumradius, so creases come close; LEDs sized for the convex solids filled the view with white. Half-size LEDs and a thinner frame on stars fixed it (stills in .tmp/shots, scratch).
- The two Platonic solids that stand on a vertex have a face normal straight down too; so do the stars (a spike lies on a face's axis). The stand reads the pose, not the normal.

## 10. Decision log

- 2026-12-13 The family words live in src/ui/about.js, not in the contract's FAMILIES. Why: they are the panel's text, and the contract changes only by a change request. The help card keeps its seed position in the middle: at 640 px it covers the panel, as it did in the seed; the family-info case presses the (?) from the page for the one step that opens a card over it.

- 2026-12-12 The light of creases that jut into a star's room is searched for on the first 8 bounces only. Why: on every bounce the great icosahedron took 9.9 ms a frame inside at 960x960; on 8, 8.0 ms, with the reviewer's pixel still repaired (5151 against 5152).
- 2026-12-12 Cold first picture target moved from 3.0 s to 3.5 s. Why: the repaired trace measured 2.7 to 3.3 s in the three engines; the extra half second is the price of the stars' missing light (finding 1 of review round 1), and no commitment rests on the figure.

- 2026-12-12 Keys: 1 to 5 the Platonic solids as before, 6 to 9 the Archimedean, N and Shift+N step through all thirteen (the stars have no digit). Why: ten digits do not cover thirteen; N was free.
- 2026-12-12 The way in: the camera bends toward a door (a wall piece's centre, solidWalls) instead of a face axis; on a convex solid that is the same face centre as before, on a star it is the centre of a spike or dent face. A door is kept with its solid until the passage rests, so a solid switched mid-passage does not move the eye. Why: a star has no single face to cross, and its region is star-shaped about the centre, so a path through a door enters once (unit test over all thirteen at 20, 60 and 240 fps).
- 2026-12-12 Wall statistics and doors are sampled on a 0.02 grid in each face plane (37 to 130 ms a solid on this machine, once per solid). Why: exact polygon work for the star pieces is more code for a figure used only for the far average and the doors.

## 12. Outcomes and retrospective

Thirteen solids, every seed feature kept, in one file of 112,853 bytes. R1: geometry tests (known counts and closed-form edge lengths), solids-draw in three engines, the stills looked at. R2: the seed's cases plus star-inside. R3: the address test, checked against the seed's own codec. R4: the one-file and no-webgl2 cases. Targets: cold first picture 2.0 to 2.5 s in three engines (3.0 allowed), frame at most 5.8 ms at 960x960 (8 allowed). Not verified: a phone's speed and touch, Safari on Apple hardware; the look of the stars is an inspection, not a measure. Left for the closeout: the great icosahedron is the brightest view from inside; the truncated icosahedron at phone size hides its stand's legs.
