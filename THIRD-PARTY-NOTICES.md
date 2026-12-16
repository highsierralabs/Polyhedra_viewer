# Third-party notices

## The release file

`docs/release/polyhedra-viewer.html` ships nothing from a third party: no library, no font,
no image, no stylesheet and no other file. It is the page shell `src/shell.html` with one
inline script, the bundle of `src/main.js` and the files under `src/` that it imports. The
geometry of the solids is public mathematics, and the build's rules (`AGENTS.md`) forbid
copying code from a web page, a shader site or a product. This is known from three things:

- **The import rule.** The gate's `imports` member refuses any import in `src/` that is not a
  relative, static import of a file inside `src/`: no package, no dynamic `import()`. The
  bundler's only entry is `src/main.js` (`scripts/build.mjs`), so nothing else can enter the
  script.
- **The build's inputs.** `scripts/build.mjs` reads two things: `src/shell.html` and the entry
  and what it imports. The shell loads nothing.
- **The gate's `one-file` case**, run on the built file: one inline script, no external
  address, no loading code; and the file opened from disk in Chromium, Firefox and WebKit asks
  for nothing but itself. A case checks what it tests: it shows that nothing is fetched and
  that no loading code is present, not by itself that no third-party text was ever pasted in;
  the import rule and the rule against copying cover that.

## Code from another project

`src/`, `scripts/`, `tests/` and `dev/` started as a copy of Platonic Solids Viewer v1.1.0
(`highsierralabs/Platonic_solids_viewer`, commit `6f1531e`), the same author's project,
released there under the MIT licence. Its notice, as that repository's `LICENSE` gives it:

> MIT License
>
> Copyright (c) 2026 Kris E. Granholm
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

The build itself is under the MIT licence: see `LICENSE`.

## The development tools

Two tools are used to build and check the page. Neither is part of the release file, neither
is committed (`node_modules/` is not tracked), and neither is distributed with the product.
They are pinned in `package.json` and `package-lock.json`; the versions and licences below
were read from each installed package's `package.json`.

| Tool | Version | Licence | Used for |
|---|---|---|---|
| esbuild (with `@esbuild/win32-x64`) | 0.28.2 | MIT | `scripts/build.mjs`, as a library: bundles and minifies `src/` into the one script |
| Playwright (with `playwright-core`) | 1.64.1 | Apache-2.0 | `scripts/verify.mjs`, `scripts/shot.mjs`: drives the browsers for the gate's cases |

The browsers the gate drives (Chromium, Firefox, WebKit) are separate programs in Playwright's
own cache outside this repository. They are used, not shipped.
