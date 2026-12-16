# Polyhedra Viewer: how it was built and checked

The [README](../README.md) shows what it is and how to use it. This page holds the detail
behind it: the stack and the commands, what was checked and what was not, every known
limit, and what the build cost. The design is [architecture.md](../architecture.md); how to
work on the code is [AGENTS.md](../AGENTS.md); the work was split into the plans in
[plans/](../plans/README.md); the record of how the build was run is
[RUN_LOG.md](RUN_LOG.md).

## How it was built

The product is plain JavaScript (ES2020 modules) and GLSL ES 3.00 on raw WebGL2, with Web
Audio for the microphone, and no library at run time. It started as a copy of Platonic
Solids Viewer v1.1.0 and keeps all of it; what changed is the geometry (each solid is a set
of face planes, their distances and a layer), the trace (it walks plane crossings and reads
the creases from a small float texture), the camera's way inside, the stand, the LED
sampler and the controls. Two development tools, neither shipped: esbuild 0.28.2 (bundles
`src/` into one inline script) and Playwright 1.64.1 (drives Chromium, Firefox and WebKit for
the checks). Node 24.14.1.

```
npm ci                    # install the two tools (seconds)
npm run build             # src/ -> dist/polyhedra-viewer.html, prints its bytes (seconds)
npm test                  # 208 unit tests (about 3 s)
npm run verify            # 22 browser cases, 32 runs in three engines (about 160 s; needs a build)
npm run gate              # plans-check, import rules, unit tests, build, verify (about 165 s)
npm run release:copy      # dist/ -> docs/release/
npm run release:check     # the release file is the built file, byte for byte
node scripts/shot.mjs --file dist/polyhedra-viewer.html --out x.png --hash "s=gsd&r=0&v=0"   # a still
```

The released file is [`docs/release/polyhedra-viewer.html`](release/polyhedra-viewer.html),
copied from `dist/` after a green gate. The site, https://highsierralabs.github.io/Polyhedra_viewer/,
serves that committed file byte for byte: `.github/workflows/pages.yml` copies it on every push
to `main` and rebuilds nothing.

## What was checked, and what was not

**The gate** (`npm run gate`). In order: every file has one owning plan
(`plans-check --unowned`); every import in `src/` is a relative, static one inside `src/`;
the 208 unit tests; the build; the 32 browser runs. On the release candidate it passed in
about 163 s.

**What the checks read.**

- *Unit tests* read the modules' output. The geometry tests compare every solid with known
  values: its planes, its corners, its creases (30 on the small and great stellated
  dodecahedra, 90 on the great dodecahedron, 210 on the great icosahedron), its flat wall
  pieces, and the edge lengths against closed forms (for example the small stellated
  dodecahedron's edge is the golden ratio times the icosahedron's). They show the shapes are
  right; they do not show the picture.
- *Browser cases* read the drawing buffer, the page and the test hook. `solids-draw` draws
  each of the thirteen solids in all three engines and asks that each is lit and that no two
  pictures are alike; `star-inside` goes into the great stellated dodecahedron and out again;
  `star-jutting-light` reads two pixels inside the great icosahedron where a reflected ray
  passes a crease jutting into the room (a probe of a fixed picture). The 30 cases carried
  over from Platonic Solids Viewer cover the presets, palettes, settings, gestures, hiding,
  full screen, the auto show, sound, the still, the link and the one-file rule.
- *Old links*: a unit test decodes Platonic Solids Viewer addresses; eight addresses decode
  the same with that viewer's own codec and with this one. Its release file and this one were
  also compared picture by picture for five old links: in the black void a cube with the
  Chase preset matched exactly (largest 8x8 cell difference 0.0); in the studio 0.4% of
  cells differed, all in the top band where the backdrop lights drift with time (that the
  difference is the capture time is inferred, not tested).

**Browsers and machine.** Chromium 1248 on an RTX 4070 SUPER through ANGLE and Direct3D 11,
Firefox 1555 and WebKit 2370, all from Playwright's cache, on Windows 10. Measured by hand,
not gated: the cold first picture (a fresh browser each time) was 2.7 to 3.3 s; a frame at
960x960 took 2 to 8 ms, the slowest being the great icosahedron seen from inside.

**Deliberate faults.** Four were planted and each was caught: every star drawn as its convex
core (`solids-draw`), an empty crease table (`solids-draw`), the great dodecahedron on the
wrong layer (the geometry tests), the way into a star straight along the gaze instead of
through a wall piece's centre (the camera tests).

**Looked at, not measured.** By the orchestrating agent, in stills at 960x960, 1280x720 and
412x915: all thirteen solids in the studio, the four stars inside and outside before and
after each change, the controls at desktop and phone sizes. The README's pictures were looked
at before they went in.

**On a phone, by hand.** The operator tried the released viewer on a Pixel 9 Pro XL on
2026-12-16 and reported, word for word: "It works well on the phone." A report by hand, not
a measurement: no frame time was read there, and which solids, settings and gestures were
tried was not recorded.

**Not verified.**

- **A tablet, and measured speed on a phone.** In the checks, touch was driven by synthetic
  events in desktop browsers; the phone above was tried by hand only, and the operator's
  tablet has not been tried.
- **Safari on Apple hardware.** WebKit ran through Playwright on Windows only.
- **Sound in a room.** The microphone was a synthetic signal, as in Platonic Solids Viewer.

**Reviewed.** Codex, model `gpt-6.2-astra` as its own output reported, in three passes: one
review of the product (15 findings, 4 of them blockers), one confirmation of the repairs, and
the agreed reserve, a confirmation of one more repair to the one blocker the first
confirmation left open. That last pass found the blocker narrowed but still open (a ray
passing two jutting edges); the operator accepted it as a limit (above). The blockers were: light from creases that jut into a star's room
went missing on some reflections; old links showed different colours on edge-dependent
presets; and two presets, Sparkle and Pulse, did nothing on the great icosahedron's short
creases. All were fixed, each with a check that fails on the code before the fix. No
stranger's-eyes pass was run (the controls are Platonic Solids Viewer's, which had one).

## Known limits

- **Inside a star, a ray that passes more than one edge jutting into the room shows the light
  of the nearest only.** Measured: up to 2.5% of the picture a little dimmer than a full trace
  in the worst view (great icosahedron in the studio), 0.06 to 1% inside the stars; the
  convex solids are not affected. Accepted by the operator as a limit (DC-01 in the run log)
  after two repairs had each covered one more case.
- **The case star-jutting-light probes two pixels of a fixed picture** and asks for trace
  scale 1: if the renderer lowered its resolution on a slow machine the case would fail on a
  correct picture, and any change to the look moves its numbers.
- **Choosing a large solid for the first time pauses for a moment**: its walls are sampled
  once, which took 37 to 130 ms on the build machine (more on a phone).
- **The first picture takes about three seconds** while the shaders compile, a second more
  than Platonic Solids Viewer.
- **The stars and the 32-face Archimedean solids cost more per pixel**; the viewer lowers its
  resolution when frames run long.
- **Inside the great icosahedron is the brightest view**: its walls carry 210 creases.
- **The light of a crease that juts into a star's room is looked for on the first eight
  reflections only**; deeper reflections are covered by the average glow.
- **A ray exactly on the extension of a face plane, or meeting two planes within float
  rounding of each other, can miss a wall for that one pixel.**
- **Chase's average colour, which lights the studio, weighs a star's short and long creases
  alike.**
- **Developer pages**: the renderer's dev page and the LED probe in `dev/` were not updated
  for the per-crease LED count and length, so the first no longer compiles and the second
  compares the wrong picture. The product and the gate do not use them.
- Carried from Platonic Solids Viewer: the microphone needs a secure (https) or local page;
  full screen in a headless browser does not resize; glass optics are simplified (no
  thickness, no refraction).

## Build cost

Figures as of 2026-12-12 23:53 (Pacific), when this section was written: the last gate run,
the release tag and the push came after and are not in them.

| | |
|---|---|
| Started | 2026-12-12 20:29, the brief |
| Elapsed | 3 h 24 min from the brief to this section |
| Active time | 74 minutes by the run log (the clock less 129 minutes waiting on the operator), against a ceiling of 240 |
| The operator's part | Four opening questions, answered in about a minute; the design approval, under a minute; one design change (DC-01), which waited 129 minutes |
| Models | Claude Opus 5.5 (`claude-opus-5-5`): orchestrated, designed, built and checked; no subagents. Review by Codex `gpt-6.2-astra`, three passes |
| API responses | 204 |
| Output tokens | 223,900 |
| Input tokens | 420 uncached, 1,032,972 written to cache, 70,198,064 read from cache |
| Metered cost | $26.65, read from Claude Code's usage log for the session |
| What the meter covers | The main session; with no subagents in this run, all of Claude's work |
| Weekly meter | 21% at the start (the session's usage log; the statusline cache said 14%, stale), 22% at this writing |

**By stage**, from the run log's progress lines, by the clock:

| Stage | Minutes | What it covers |
|---|---:|---|
| Opening set and design | 19 | the questions, the repository, the prototype of all thirteen solids, the design, to the approval |
| The build | 20 | T00: the seed, the geometry, the stars fitted and looked at, the checks and the planted faults |
| Review rounds and repairs | 35 | three Codex passes, two batches of repairs, the measurement for DC-01; the README, stills and build page were written in the waits |
| Release and closeout | about 5 | after the operator's answer |

**By agent**, from Claude Code's own transcript, each API response counted once:

| Agent | Model | API responses | Input (uncached) | Output | Cache writes | Cache reads | First to last response |
|---|---|---:|---:|---:|---:|---:|---:|
| Main session | `claude-opus-5-5` | 204 | 420 | 223,900 | 1,032,972 | 70,198,064 | 204 min |

**How to read these.**

- The dollar figure is what Claude Code metered at API prices. On a subscription it is an
  estimate of the work's size, not a bill.
- The weekly meter is the account's, so a change in it is an upper bound if other sessions
  ran in the same hours.
- Not counted: the reviewer's own usage (Codex, another service, on its own subscription),
  and the machine's work (browser runs, builds).
- The main session's 204 minutes from first to last response include the 129-minute wait on
  the operator.
