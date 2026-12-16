# Polyhedra Viewer

**[Open the app](https://highsierralabs.github.io/Polyhedra_viewer/)** - it runs in your browser, with nothing to install.
Or download the one file, [`docs/release/polyhedra-viewer.html`](docs/release/polyhedra-viewer.html),
and open it from disk.

Thirteen polyhedra as infinity-mirror LED lamps: the five Platonic solids, four Archimedean
solids and all four Kepler-Poinsot star polyhedra. Each lamp has a dark frame, LEDs along every
edge, and faces of one-way mirror glass, so the lights repeat into what looks like endless
depth. Every reflection is worked out live, for every pixel, in the solid's own mirrors. That
includes the stars, whose rooms are star-shaped: their spikes and dents reflect into each
other, and you can fly inside them.

[![The great stellated dodecahedron in the dark studio](docs/screenshots/lead.jpg)](https://highsierralabs.github.io/Polyhedra_viewer/)

| | |
|---|---|
| ![The great icosahedron in discrete dots in the black void](docs/screenshots/great-icosahedron-dots.jpg) | ![The truncated icosahedron in outer space](docs/screenshots/truncated-icosahedron-space.jpg) |
| ![Inside the small stellated dodecahedron](docs/screenshots/inside-small-stellated.jpg) | ![The rhombicuboctahedron in the Ember palette](docs/screenshots/rhombicuboctahedron-ember.jpg) |

## What it does

- **Thirteen lamps.** Platonic: tetrahedron, cube, octahedron, dodecahedron, icosahedron.
  Archimedean: cuboctahedron, icosidodecahedron, truncated icosahedron, rhombicuboctahedron.
  Kepler-Poinsot: small stellated dodecahedron, great dodecahedron, great stellated
  dodecahedron, great icosahedron.
- **Stars with their own mirror rooms.** LEDs run along every edge of a star's outer surface,
  its ridges and its valleys, and the reflections follow the star's own shape.
- **Two LED styles:** discrete dots or diffused strips, with 4 to 40 LEDs an edge.
- **Nine animated presets and eight palettes**, with hue, speed, brightness and reflection
  depth to set.
- **Three settings:** a dark studio with a stand and a glossy table, a black void, and outer
  space with stars and a nebula.
- **Go inside:** pass through the glass and look around the mirror room from within.
- **Sound mode:** the LEDs follow your microphone.
- **A display piece:** full screen, controls that hide completely, auto-rotate, and an auto
  show that changes the lamp by itself.
- **Keep it:** save the picture as a PNG, or copy a link that holds the exact look.
- **One file:** the whole viewer is a single HTML file of about 121 kB with no library. It
  works offline.

## How to use it

**Look around**

| Do this | To |
|---|---|
| Drag (mouse, or one finger) | Turn the lamp. Inside it, look around |
| Scroll, or pinch with two fingers | Zoom. Keep zooming in to pass through the glass; zoom out to come back |
| Arrow keys, `+` and `-` | Turn and zoom in small steps |
| Double-click or double-tap | Bring hidden controls back |

**Change the lamp** with the Controls panel, where the solids are grouped as Platonic,
Archimedean and Kepler-Poinsot (the (?) beside each family's name opens a short card on
what the family is and on each of its solids), or from the keyboard:

| Key | What it does |
|---|---|
| `1` to `5` | Tetrahedron, Cube, Octahedron, Dodecahedron, Icosahedron |
| `6` to `9` | Cuboctahedron, Icosidodecahedron, Truncated icosahedron, Rhombicuboctahedron |
| `N`, `Shift+N` | Next solid, the stars included; the one before |
| `P`, `Shift+P` | Next preset, the one before |
| `L` | Dots or strips |
| `B`, `Shift+B` | Next setting (studio, void, space), the one before |
| `I` | Go inside, or come out |
| `R` | Auto-rotate on or off |
| `A` | Auto show on or off |
| `M` | Sound mode (the microphone) on or off |
| `F` | Full screen |
| `H` | Hide the controls, or bring them back (`Esc` also brings them back) |
| `S` | Save the picture as a PNG |
| `C` | Copy a link to this look |
| `?` | Show the keys on the page |

![The controls panel, with the solids in their three families](docs/screenshots/controls.jpg)

## Sharing a look

The page address always holds the current look: the solid, the LEDs, the setting and the
viewpoint. Copy it (the Copy link button, or `C`) and whoever opens it sees the same lamp.
A link made by
[Platonic Solids Viewer](https://github.com/highsierralabs/Platonic_solids_viewer) opens here
with the same look.

## Sound mode and your microphone

Sound mode asks the browser for the microphone and makes the LEDs follow what it hears. The
sound goes to an analyser inside the page and nowhere else: it is not played, recorded, stored
or sent, and the page makes no network request at all. Refuse, and the presets carry on. A
link never switches the microphone on.

## Good to know

- It needs WebGL2, which every current browser has. Without it the page says so.
- The first picture takes two to three seconds while the page prepares its shaders.
- Inside a star, a ray that passes several jutting edges shows the nearest one's light only,
  so a small part of some star views is a little dimmer than a full trace would be.
- The stars and the 32-face Archimedean solids take more work per pixel than the Platonic
  solids; on a slower device the viewer lowers its resolution to keep moving.
- It was built and checked on a desktop with a discrete GPU in Chromium, Firefox and WebKit,
  and tried by hand on a phone, a Pixel 9 Pro XL, where it works well. It has not been tried
  on a tablet, with real sound in a room, or in Safari on Apple hardware.
- Every known limit is listed in [docs/BUILD.md](docs/BUILD.md#known-limits).

## Under the hood

Plain JavaScript and GLSL on raw WebGL2, with Web Audio for the microphone. Each solid is a
set of face planes and a layer: a point is inside when it is outside at most that many planes.
Layer 0 is a convex solid. Layers 1, 2 and 3 of the dodecahedron's planes are the three
dodecahedral stars, and layer 6 of the icosahedron's planes is the great icosahedron. A ray
is followed for every pixel through its reflections in those walls, counting plane crossings,
and the LEDs are lights inside that mirror room. The stack, the commands, what was checked and
by whom, and the design are in [docs/BUILD.md](docs/BUILD.md),
[architecture.md](architecture.md) and the [run log](docs/RUN_LOG.md).

## Licence

[MIT](LICENSE). Its code started as a copy of Platonic Solids Viewer, also MIT; that notice
and the notices for the two development tools are in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). Nothing from a third party ships in the app.

## Build cost

| | |
|---|---|
| Time | 3 h 24 min from the brief to the release notes, 74 minutes of it active |
| The operator's part | Four opening questions, the design approval, one design change |
| Agents | Claude Opus 5.5 orchestrating and building, no subagents; Codex `gpt-6.2-astra` reviewing, three passes |
| Output | 223,900 output tokens in 204 API responses |
| Metered cost | $26.65 at API prices: an estimate of the work's size on a subscription, not a bill |

The detail is in [docs/BUILD.md](docs/BUILD.md#build-cost).
