# Polyhedra Viewer: architecture

Platonic Solids Viewer grown by eight solids: the five Platonic solids, four Archimedean
solids and the four Kepler-Poinsot star polyhedra, each drawn as an infinity-mirror LED
lamp in one HTML file, the mirrors traced per pixel in a WebGL2 fragment shader. It starts
from a copy of Platonic Solids Viewer v1.1.0 (the operator's own repository, MIT, commit
`6f1531e`) and keeps every feature it has.

Status: approved by the operator, 2026-12-12, tag `polyhedra-viewer-design-1`; revised by DC-01, approved 2026-12-12, tag `polyhedra-viewer-design-2`; revised by DC-02 (public under MIT, a Pages site), approved 2026-12-16, tag `polyhedra-viewer-design-3`.

Evidence tags: `[O]` observed in this build on this machine (the prototype, 2026-12-12);
`[N]` observed in `Platonic_solids_viewer` on this machine at the same tool versions,
carried over and not re-run here; `[I]` inferred, not tested; `[M]` from memory.

## 1. Overview

### What the user gets

- **Thirteen mirror lamps.** The five Platonic solids as before; the cuboctahedron,
  icosidodecahedron, truncated icosahedron and rhombicuboctahedron; the small stellated
  dodecahedron, great dodecahedron, great stellated dodecahedron and great icosahedron.
  Each has a frame, LEDs along every edge of its outer surface, mirror faces, and the
  lattice of its own reflections behind the glass. A star's room is star-shaped, so its
  reflections come from its spikes and dents.
- **Everything Platonic Solids Viewer does, for every solid.** LED dots or strips,
  presets, colours, speed, brightness and depth; sound mode; the three settings; turning,
  zooming, going inside and coming back out; full screen; hidden controls; auto show; a
  PNG still; a page address that holds the look.
- **One file.** A single HTML file that runs from disk or from a server.

### Requirements

| Id | Requirement |
|---|---|
| R1 | Each of the thirteen solids named above can be chosen and is drawn as an infinity-mirror lamp: a frame along the edges of its outer surface, LEDs along those edges, mirror faces, and the true mirror images of the LEDs in that solid's own walls repeating into depth |
| R2 | Every requirement of Platonic Solids Viewer v1.1.0 (its R2 to R9: LED styles and presets with their controls, sound mode, the three settings, turning, zooming and going inside, full screen and hidden controls, auto show, the PNG still, the page address) holds for every one of the thirteen solids. In ordinary use the view does not jump, the picture does not go blank and the controls keep answering |
| R3 | A page address made by Platonic Solids Viewer opens here with the same look |
| R4 | The viewer is one HTML file. It runs opened from disk or served, makes no network request, and needs no library and no other file. Where the browser has no WebGL2 it says so instead of showing a blank page |

Readings the checks will test:

- **R1, "the edges of its outer surface".** For a star these are every crease of its
  outer surface, ridges and valleys: 30 on the small stellated and great stellated
  dodecahedra, 90 on the great dodecahedron, 210 on the great icosahedron `[O]`, as the
  prototype draws them. The glass has no thickness and does not refract, as before.
- **R1, inside a star** (DC-01, approved by the operator 2026-12-12). Where one reflected
  ray passes more than one crease that juts into the star's room, the light of the nearest
  is added; the others are left out. Measured before approval: up to 2.5% of the picture
  a little dimmer in the worst view (great icosahedron in the studio), 0.06 to 1% inside the
  stars; the convex solids are not affected.
- **R2, inside a star.** Going inside puts the eye in the star's central cell; the walls
  seen from there are the star's own (its spikes or its dents), not the inner solid's.
- **R2, auto show.** It walks all thirteen solids.

### Non-goals and gaps

Non-goals for this release:

- No other solids: not the nine other Archimedean solids (the snubs among them), not the
  other uniform star polyhedra, compounds or custom shapes.
- Nothing in `Platonic_solids_viewer` changes; whether this build later replaces it there
  is the operator's decision.
- As in Platonic Solids Viewer: no sound source but the microphone, no pattern editor, no
  video export, no installable app, no virtual reality, simplified glass optics.
- The licence and going public were left as the operator's decisions; decided on
  2026-12-16 (DC-02): MIT, a public repository and a GitHub Pages site that serves the
  release file, beside Platonic Solids Viewer, which stays as it is.

Gaps known now, which the closeout will repeat:

- **Phone speed.** The 32-face solids cost about four times the dodecahedron per pixel
  `[O]`; the viewer's resolution scaler lowers the resolution to hold the frame time `[N]`,
  but nothing here runs on a phone. The operator's phone and tablet are the check.
  2026-12-16: the operator reported the release works well on a Pixel 9 Pro XL (by hand,
  nothing measured); the tablet is not tried.
- Carried from Platonic Solids Viewer `[N]`: touch only by synthetic events; the
  microphone only on an https or local page; sound checked with a synthetic signal;
  Safari on Apple hardware not verified; full screen in a headless browser does not resize.

## 2. Tech stack

Unchanged from Platonic Solids Viewer `[N]`: plain JavaScript (ES2020 modules) and GLSL ES
3.00 in template strings; WebGL2 and Web Audio at run time with no library; esbuild
0.28.2 as the bundler; Playwright 1.64.1 as a library for the browser checks; `node --test`
on Node 24.14.1 `[O]` (installed here by `npm ci`, 2026-12-12).

### What the prototype showed

The prototype is a copy of the viewer's source in `.tmp/proto/` (ignored scratch) with the
geometry and the trace generalized as §3 says. Commands and what they printed `[O]`:

```
node .tmp/proto/report.mjs        (geometry against known counts; abridged)
  cubocta  planes 14 layer 0 hullV 12 ok  creases 24 ok   lens 1.0000
  icosid   planes 32 layer 0 hullV 30 ok  creases 60 ok   lens 0.6180
  trunci   planes 32 layer 0 hullV 60 ok  creases 90 ok   lens 0.4035
  rhombc   planes 26 layer 0 hullV 24 ok  creases 48 ok   lens 0.7148
  ssd      planes 12 layer 1 hullV 12 ok  creases 30      lens 1.7013
  gd       planes 12 layer 2 hullV 12 ok  creases 90      lens 0.6498/1.0515
  gsd      planes 12 layer 3 hullV 20 ok  creases 30      lens 1.8683
  gi       planes 20 layer 6 hullV 12 ok  creases 210     lens 0.6650/0.2540/1.7013
  (the five Platonic solids: vertex and edge counts as before, all ok)
sh .tmp/proto/shots.sh            24 stills at 960x960, Chromium on the RTX 4070 SUPER:
  frame 1.5 to 4.5 ms with bloom (Archimedean 2.3 to 4.5, stars 1.5 to 4.3), no console error
node .tmp/proto/ttf.mjs <file> <engine> <hash>   cold first picture, studio unless said:
  original viewer, dodecahedron:  chromium 1433 ms, firefox 1571, webkit 1373
  prototype, dodecahedron:        chromium 2229 ms, firefox 2317, webkit 2407
  prototype, great icosahedron:   chromium 2606 ms, firefox 2550, webkit 2650
  prototype, trunc. icos., space: chromium 2559 ms, firefox 2933, webkit 2921
  no console error in any; the dodecahedron's centre reads 193277 against the original's 193278
```

- The four stars are layers of two plane sets, checked by their hull vertices (12, 12, 20
  and 12, the known vertex arrangements) and by their crease lengths: the great
  dodecahedron's long creases are the icosahedron's edge, and the great icosahedron's
  long creases are the small stellated dodecahedron's edges, which the two share `[O]`.
- The stills were looked at: all eight new solids read as what they are, in strips and
  dots, outside and inside. Known faults of the prototype `[O]`: inside a star the near
  strips burn white over much of the view (the eye stands close to many creases); the
  frame band keeps one width, which covers 39 to 58 percent of a star's walls against 10
  to 22 percent on the convex solids; the page is still titled Platonic Solids Viewer.

## 3. System design

The module map, the one-way settings store, the frame and the GLSL assembly are
Platonic Solids Viewer's, unchanged `[N]` (its architecture §3, copied here as part of
the seed). What changes:

**A solid is a set of planes and a layer.** Each solid is its face planes (unit normal
`n_i`, offset `h_i`) and a layer `k`: a point is inside when it lies outside at most `k`
of the planes. Layer 0 is a convex solid (Platonic, and Archimedean with two or three
offsets); layers 1, 2 and 3 of the dodecahedron's twelve planes are the small stellated
dodecahedron, the great dodecahedron and the great stellated dodecahedron; layer 6 of the
icosahedron's twenty planes is the great icosahedron. Its walls are the boundary of that
region. The geometry module derives everything else on the CPU from that: the vertices,
the pose, the creases (every plane pair's line walked across the other planes, kept where
the region has a corner), the edge length used for LED spacing, the wall area.

**The trace walks plane crossings.** From inside, a ray goes to the next plane crossing
ahead, counts, and meets a wall when the count passes the layer (a convex solid keeps the
single nearest-plane step). From outside, it walks crossings until the count falls to the
layer. The nearest creases of a wall point come from a 32 x 32 crease table (a float
texture: for each plane pair, up to two crease pieces along its line), so LEDs and frame
sit only on real creases and each piece has its own length. Up to 32 planes.

**What follows from it.** The contract constants grow (`MAX_PLANES` 32, edge ids
`lo * 32 + hi`, plus 1024 for a line's second crease piece). The camera, the studio stand,
the LED sampler and the address codec read the new geometry. The list of solids grows to
thirteen, grouped Platonic, Archimedean, Kepler-Poinsot in the controls.

## 4. Contracts

`src/contracts.js` (constants, the solid list, the settings schema, the GLSL contract) and
`src/core/solids.js` (the geometry above). Owned by `T00-build`; with one build plan there
is no freeze to request.

## 5. Quality and budgets

Starting values, the build's to move with a decision-log entry:

- Cold first picture in each engine: 3.5 s at most (prototype 2.2 to 2.9 s; moved from 3.0 s, D-07).
- Frame at 1280x720 on this machine's GPU, any solid, any setting: 8 ms at most.
- The file: 140 KB at most (prototype 110,894 bytes).
- Every Platonic Solids Viewer budget not named here stays as it was.

## 6. Verification

The check budget is small mode's (2 cases a new commitment, a gate of 5 minutes, 3 to 5
planted faults, check work at most a third of the product's). One exception, stated for
approval: Platonic Solids Viewer's own 207 unit tests and 19 browser cases are carried over
and kept passing, not counted against the budget; they are already written and reviewed.

| Req | Check | Reads | Leaves unshown |
|---|---|---|---|
| R1 | Unit tests of the geometry: each solid's vertex, plane and crease counts and lengths against the known values; inside and outside points | the module's output | the picture |
| R1 | Browser case: each of the thirteen solids drawn in Chromium, the canvas lit and different from every other solid's; one star and one Archimedean solid in Firefox and WebKit | the canvas | whether it looks right |
| R1 | Inspection by the orchestrator: a sheet of all thirteen, strips, dots and inside, at 1280x720 and 412x915 | the page | |
| R2 | The carried-over browser cases, run over the new build, with a star as the solid wherever a case names one | the page, the canvas, the hook | as in Platonic Solids Viewer |
| R2 | Browser case: going inside and out of a star, the canvas lit inside, the hook's `inside` true then false | the canvas, the hook | how it feels |
| R3 | Unit test: Platonic Solids Viewer addresses for each of its five solids decode to the same settings | the codec | |
| R4 | The carried-over one-file and no-request cases | the file's text, the requests | |

Not verifiable here: a phone's speed and touch, Safari on Apple hardware, music in a room.

The gate: `npm run gate` (plans-check with `--unowned`, the import rules, the unit tests,
the build, the browser cases). Release check: `npm run release:check` (the release file is
the built file, byte for byte).

## 7. What is agreed

Approved by the operator on 2026-12-12 (tag `polyhedra-viewer-design-1`); A2's readings revised by DC-01, approved the same day (tag `polyhedra-viewer-design-2`); A3 and A6 revised by DC-02, approved 2026-12-16 (tag `polyhedra-viewer-design-3`). The rows below change only with the
operator's approval. Everything else in this file is a starting value: the build may
change it and records why in the decision log (§9).

| Id | Agreed | Where |
|---|---|---|
| A1 | The user gets what the headings of §1 "What the user gets" name; the detail under each is a starting value | §1 |
| A2 | Requirements R1 to R4 as worded in §1, read as "Readings" says. The numbers and methods in §5 and §6 are targets, not part of this row | §1 |
| A3 | The thirteen solids named in §1, and no others: the non-goals stay non-goals (no other Archimedean or star solids, no change to `Platonic_solids_viewer`, the viewer's own non-goals). Since DC-02: an MIT licence file, and the repository and its site public | §1 |
| A4 | A new repository started from a copy of Platonic Solids Viewer v1.1.0, keeping all its features; one HTML file with no library at run time | answers, §2 |
| A5 | The reflections are traced per pixel on WebGL2 in each solid's own walls, the stars' star-shaped rooms included | §3 |
| A6 | Delivery: a GitHub repository, `highsierralabs/Polyhedra_viewer`, pushed at milestones and at the release; private until DC-02, then public, with a GitHub Pages site at https://highsierralabs.github.io/Polyhedra_viewer/ that serves the committed release file | answers, DC-02 |
| A7 | Small mode. Review: one Codex `gpt-6.2-astra` round and one confirmation, and one more repair and confirmation held for a blocker; every pass counted. Ceiling: 240 minutes of active time | answers, local notes |

## 8. Task decomposition

| Task | Plan | Owns | Needs |
|---|---|---|---|
| T00 | `plans/T00-build.md` | the manifest and lockfile, `src/**`, `scripts/**`, `tests/**`, `dev/**` | the approval |
| T01 | `plans/T01-release.md` | `README.md`, `docs/BUILD.md`, `docs/screenshots/**`, `docs/release/**`, `THIRD-PARTY-NOTICES.md`; since DC-02 `LICENSE` and `.github/**` | T00 |

Order: `T00 -> T01`. One implementer, the orchestrator itself (the session's model, Opus
5.5, which the local notes let build).

## 9. Decision log

| Id | Decision | Why |
|---|---|---|
| D-01 | Start from a copy of Platonic Solids Viewer v1.1.0 (`6f1531e`), its checks included | The operator's answer; the features and their checks exist and were reviewed |
| D-02 | One model for all thirteen: planes, offsets and a layer | The prototype drew every solid with it, and it reproduces the Platonic picture; the alternatives (a triangle mesh traced per pixel; convex cells joined by portals) cost more per pixel or more code. Lost: a separate star renderer |
| D-03 | Creases in a float texture rather than uniforms | 32 planes give 496 pairs, past a phone's uniform room `[I]`; a texture read only near a candidate crease is cheap |
| D-04 | LEDs on every crease of a star, valleys included | It is what the prototype drew and it reads as the star; ridges only would leave the great icosahedron's dents dark. A starting value |
| D-05 | Stars stand on a spike tip; Archimedean solids on their largest face | The viewer's stand already holds a solid on a vertex or a face; this is the pose the prototype drew |
| D-06 | The orchestrator implements T00 itself | Small mode allows it on a session whose model may build; the prototype is already in its hands |
| D-08 | 2026-12-12: DC-01, approved by the operator: inside a star, a ray passing several jutting creases shows the nearest one's light (R1 reading) | Review rounds 1 to 3 found the missing light of jutting creases; two repairs added the nearest, and a third was not the run's to make with the count used up. Measured cost in the run log |
| D-09 | 2026-12-16: DC-02, approved by the operator: MIT, the repository public, a Pages site serving the committed release file (A3, A6) | The operator asked for the viewer on github.io so people can try it from the repository's page. A Pages site is public whatever the repository's visibility, and a private repository's site needs a paid plan `[M]`, so the site means going public; MIT is the licence of the code it started from, the operator's own |
| D-07 | 2026-12-12: the cold first picture target goes from 3.0 s to 3.5 s | The repair for light from creases that jut into a star's room (review round 1) brought it to 2.7 to 3.3 s; a starting value, and no commitment rests on it |

## 10. Open risks

| Risk | Mitigation |
|---|---|
| The star walk slows the first compile (2.2 to 2.9 s against 1.4 to 1.6) and could cross a limit on a phone's compiler | Measure cold in three engines after every GLSL change; keep each heavy function at one call site, as the viewer does; a separate convex path where the layer is 0 |
| Phone frame time on 32-plane solids | The resolution scaler; measure here at a phone's size; the operator's phone is the real check |
| Inside a star: white glare and the eye's passage through a spike | A first milestone of the inside view: where the eye stands, how the first-wall glare is held |
| The frame band too heavy on small star facets | Scale the band with the crease length for stars; look at it |
