# Run log: Polyhedra Viewer

The record of how this build was run: what was asked for, what was agreed, what changed,
and what went wrong along the way. Written only by the orchestrating agent, at the time
each thing happens. Times are read from the clock when the thing happens, never
estimated ahead: a time is written after its event, from the clock or from the event's own
record (a file's time, a commit's), and a row for something still to come stays empty.
The design is in [architecture.md](../architecture.md); the work is in
[plans/](../plans/README.md).

This build was started with the `go-claude-go` skill. An agent picking the run up reads
that skill first, then this file.

## Kickoff

| | |
|---|---|
| Started | 2026-12-12 20:29 (PST, read from the clock before the first question) |
| Mode | Small, chosen by the operator in the size question (recommended): the build extends a copy of a gated, released product; it is local and reversible, deploys nothing, and one implementer can do it |
| Main session model | Claude Opus 5.5 (`claude-opus-5-5`) |
| Subagent models | Opus, the session's model (the local notes: subagents run on the session's model; Fable is never a subagent). One executor for `T00-build`; one Sonnet stranger's-eyes pass at most |
| Review count | One round on the product and one confirmation of its repairs, with one more repair and confirmation held in reserve for a blocker; every request counted. Reviewer: Codex, `gpt-6.2-astra` (probe at 20:30 answered `ok`, header `model: gpt-6.2-astra`) |
| Ceiling | 240 minutes of active time (the local notes' small-mode figure), three-quarter mark at 180 |
| Usage at start | Not readable as one figure. Read 20:30: `~/.claude/usage-log/latest-<this session>.json` said 7-day 21%, `cost.total_cost_usd` 1.11; the statusline cache said 7-day 14%. The two disagree |
| Meter | Not known: whether `cost.total_cost_usd` counts the subagents has not been established. Recorded as partial |
| Delivery | Private remote, `highsierralabs/Polyhedra_viewer`, to be created at the first push after the design approval |

**The brief, word for word:**

> One of the non-goals in the Platonic_solids_viewer/ was Archimedean and Kepler-Poinsot shapes. Let's take a look at implementing a few of them. I want to see a prototype of the shapes before committing to the build.

**Opening questions.** One call, four questions, asked at about 20:31 and answered by 20:32.
The options offered, and the answer given, word for word.

1. "Polyhedra (go-claude-go): where should the new shapes live? I will call the build
   Polyhedra_viewer (slug polyhedra-viewer) unless you say otherwise. The public
   Platonic_solids_viewer stays untouched either way, unless you pick the last option."
   Options: "New repo, seeded (Rec.)" (a new repo started from a copy of the viewer's MIT
   source, keeping the five Platonic lamps, adding the new shapes beside them, every
   viewer feature kept); "New repo, new shapes only"; "Inside the existing viewer".
   **Answer: "New repo, seeded (Rec.)"**
2. "Polyhedra: which shapes count as 'a few'? Kepler-Poinsot stars are not convex, so they
   need a new trace. Archimedean solids are convex, with mixed faces (up to 92 on the snub
   dodecahedron)." Options: "4 stars + 4 Archimedean (Rec.)" (all four Kepler-Poinsot
   stars, plus the cuboctahedron, icosidodecahedron, truncated icosahedron and
   rhombicuboctahedron); "All 4 stars + all 13 Archimedean"; "Kepler-Poinsot stars only";
   "Archimedean only". **Answer: "4 stars + 4 Archimedean (Rec.)"**
3. "Polyhedra: what size of run? The prototype comes first either way: you see it at the
   design approval, before any build code is written." Options: "Small (Rec.)" (two plans,
   one Opus implementer, a 240-minute active-time ceiling, one Codex Astra round, one
   confirmation and the reserve); "Full". **Answer: "Small (Rec.)"**
4. "Polyhedra: delivery of the new repository?" Options: "Private GitHub repo (Rec.)"
   (create highsierralabs/Polyhedra_viewer, private, push at milestones); "Local commits
   only". **Answer: "Private GitHub repo (Rec.)"**

Not asked, given the cautious default: no use of the operator's files or data beyond the
viewer's own source, which the first answer offered; nothing that costs money; only the
platforms testable here. Each is in the design as a non-goal or a gap.

## Design approval

| Design | Tag | Approved | The operator's words |
|---|---|---|---|
| 1 | `polyhedra-viewer-design-1` | 2026-12-12 20:47 | "Approve and build (Rec.)" (the option chosen in the approval question; no changes asked for) |

## Clock

- 20:29, run started, 0 active minutes
- 20:32, opening questions answered, repository adopted, 3 active minutes
- 20:47, prototype done (all thirteen solids drawn in three engines), design 1 committed
  (`dc6ab57`), put to the operator with the prototype, 18 active minutes
- 20:48, design 1 approved, 19 active minutes; private repository created and pushed with the design tag
- 20:54, T00 M1 committed (seed and geometry, 205 unit tests pass), 25 active minutes
- 21:00, T00 M2 committed (stars fitted, all thirteen looked at), 31 active minutes
- 21:07, T00 M3 committed, T00 done; gate PASSED in 154 s; 38 active minutes
- 21:08, review round 1 sent to Codex Astra (request file 21:08:21), 39 active minutes
- 21:15, review round 1 returned (output file 21:15:16; 15 findings), 46 active minutes
- 21:29, repairs batch gated (PASSED, 160.5 s; clock 21:29:04) and committed, 60 active minutes
- 21:30, confirmation round 2 sent (request file 21:29:45), 61 active minutes
- 21:34, round 2 returned (output file 21:34:03): finding 1 still open; the reserve used (agreed in A7)
- 21:38, reserve repair gated (PASSED, 32 cases, 163.2 s) and committed (21:38:37), 69 active minutes
- 21:39, reserve confirmation (round 3 of 3) sent (request file 21:38:46), 70 active minutes
- 21:41, round 3 returned (output file 21:40:49): finding 1 still open; count and reserve used up
- 21:43, DC-01 measured and written (commit 21:42:49), 74 active minutes. Note: the lines from 21:08 to 21:41 were first written from estimates; corrected here from the request and output files and the commits (I-01)
- 21:43, the release file, README, build page and notices committed; DC-01 asked
- 23:52, DC-01 answered (accepted as a limit), 74 active minutes (the wait taken out)
- 23:54, closeout written, 76 active minutes

**Waits on the operator.**

- Asked about 20:31, answered by 20:32: the opening questions. Under a minute; nothing
  taken out.
- Asked about 20:47, answered by 20:47:51: the design approval. Under a minute; nothing
  taken out.
- Asked 21:43:30, answered 23:52:46: DC-01. Nothing of the run was working (the release
  file and documents were committed at 21:43:21, before the question): 129 minutes taken out.

## Design changes

| Id | Raised | Agreed item | What | State | Design tag after |
|---|---|---|---|---|---|
| DC-01 | 2026-12-12 21:43 | A2 (R1, "the true mirror images of the LEDs in that solid's own walls") | Inside a star a reflected segment that passes two creases jutting into the room shows the light of one of them | approved 23:52: accepted as a limit | `polyhedra-viewer-design-2` |
| DC-02 | 2026-12-16, before 07:56, the first clock reading of that session (after the run) | A3 (no licence file, nothing public), A6 (a private repository) | MIT, the repository public, a Pages site that serves the committed release file, beside Platonic Solids Viewer | approved 2026-12-16 | `polyhedra-viewer-design-3` |

### DC-01

**Agreed item.** A2: R1 as worded, "the true mirror images of the LEDs in that solid's own walls repeating into depth".

**Evidence.** Review round 1 found that inside a star a ray passing a crease that juts into the room, between two walls, never sampled that crease (finding 1). Repair 1 (6b19362) added the nearest such crease; round 2 found it gave up when the nearest line held no crease. The reserve repair (daed894) takes the nearest real crease; round 3 found a segment that passes two (great icosahedron inside, pixel 193,475, planes 4 and 19 then 3 and 18). A scratch build that also samples the second-nearest crease, compared with the product at 1280x720 (8x8 cells, mean of r+g+b, 0 to 765): great icosahedron inside 0.8% of cells differ by more than 8, largest 26; great stellated dodecahedron inside 1.0%, largest 32; small stellated dodecahedron inside 0.06%, largest 13; great icosahedron in the studio 2.5%, largest 122; great stellated dodecahedron in the studio 1.0%, largest 90. The convex solids are not affected (the search runs only on stars). Two repairs of this behaviour have failed, and the agreed count with its reserve is used up, so a third is not the run's to make.

**Options.**
1. Accept it as a limit (recommended): R1's reading gains "inside a star, a reflected segment that passes more than one crease jutting into the room shows the light of the nearest"; the run closes complete with this limit, releases daed894 as v1.0.0 and pushes it. Cost: none further; the stars lose a little light on up to 2.5% of the picture in the worst view measured.
2. A continuation with a new count: one more repair (the two or three nearest jutting creases on each segment, as the scratch build does, through the one led_color call) and one Codex confirmation. Cost: about 30 more minutes, more frame time on the stars (not measured yet) and compile time, and no promise that a confirmation finds nothing more (a segment can pass three).
3. Stop: no release and no tag; the build stays at daed894 on the private remote.

**The operator's answer** (23:52), word for word: "Accept as a limit (Rec.)". Applied as an R1 reading in architecture.md (D-08), design tag `polyhedra-viewer-design-2`.

**Blocked meanwhile.** The release tag and its push. Not blocked: the README, the build page, the stills and the release file, which are the same under options 1 and 3 and are written while the question waits.

### DC-02

**Agreed items.** A3: "no licence file, nothing public". A6: "a private GitHub repository".

**Asked.** After the run, on 2026-12-16, the operator: "I also want to add the polyhedra viewer to my github.io so people can try it from the repo page."

**Evidence.** A Pages site is public whatever the repository's visibility; serving one from a private repository needs a paid plan (from memory, not checked: the account's plan was not readable). No `highsierralabs.github.io` user-site repository exists, so the address is a project site, as for the operator's other builds. The kit 1.1 safety scan, which reads binary files too, found nothing in any of the 27 commits; every commit's author and committer is the repo-local noreply address.

**Options put** (each with a recommendation): make the repository public; MIT, as the seed; beside Platonic Solids Viewer, not replacing it; publish the history as is; hooks to kit 1.1 before the push; the repository's website field set to the site.

**The operator's answer**, word for word: "Looks good. All approved as recommended. Proceed." Work in `plans/T01-release.md` M3; the commit, the push, the visibility and Pages each wait for the operator's word after the diff.

## Reviews

| Round | When | What was reviewed | Reviewer | Model as reported | Findings | Confirmed | Fixed in |
|---|---|---|---|---|---|---|---|
| 1 of 2 (defects, unprimed: a packet of src, scripts, tests, dev, architecture.md, AGENTS.md, package.json at 2ec7749; no run log, no plans) | sent 21:09; output file 21:15 | the product at 2ec7749 | Codex, `codex exec -s read-only` | gpt-6.2-astra (header of the output) | 15: 4 marked BLOCKS, 11 LESS; 2 of them in checks | 15 of 15; blockers: 4 (R1 light from creases jutting into a star's room, R3 edge ids, R2 sparkle and pulse on short creases) | 6b19362: 4 blockers and 5 more fixed; 6 written down as limits (triage-1.md in the review folder) |
| 2 of 2 (confirmation of the repairs; given the findings and the changed paths; may read the build folder, so it can see the run log and the plans) | sent 21:30 (request file 21:29:45); output file 21:34:03 | the repairs 2ec7749..6b19362 | Codex, `codex exec -s read-only` | gpt-6.2-astra | 9 checked: 6 fixed, finding 1 not fixed (BLOCKS R1), 5 and 12 partly; 3 side effects, LESS | finding 1 confirmed open (a repair that was incomplete); the rest LESS, written down as limits (triage-2.md) | daed894 (the reserve repair) |
| 3 of 3 (the reserve: confirmation of the one repair to finding 1; given that change alone) | sent 21:39 (request file 21:38:46); output file 21:40:49 | 7676667..daed894 | Codex, `codex exec -s read-only` | gpt-6.2-astra | 2: finding 1 still open, BLOCKS R1 (a segment can pass two jutting creases; one is kept); the new case can fail if the renderer steps its scale down, LESS | finding 1 confirmed by a diagnostic build (below); the case finding confirmed by reading | not repaired: the count and the reserve are used up, and two repairs of this behaviour have failed; DC-01 |

## Decisions made for the operator

| Date | Decision | Where it is recorded |
|---|---|---|
| 2026-12-12 | Keys: 1 to 5 Platonic, 6 to 9 Archimedean, N and Shift+N through all thirteen; the stars have no digit | plans/T00-build.md, Decision log |
| 2026-12-12 | Stars get a thinner frame (0.014 against 0.034) and half-size LEDs, so the inside of a star is not washed white | plans/T00-build.md, Progress M2 |
| 2026-12-12 | No stranger's-eyes pass (small mode allows at most one, and it is optional). Why: every control and gesture is the reviewed viewer's, unchanged, with its 30 browser cases passing; the new surface (the picker, the stars, the way in) was looked at in stills and is covered by solids-draw and star-inside; and a subagent started from this session would load AGENTS.md and be no stranger | here |

## Incidents

| Id | When | What happened | What it cost | How it stands |
|---|---|---|---|---|
| I-01 | 2026-12-12 21:43 | Clock lines from 21:08 to 21:41 and two review rows were written with estimated times instead of readings | Times off by up to 7 minutes until corrected | Corrected from the request and output files and the commit times (e835e65); every later time is read from the clock or a file |

## Resumptions

| When | By | From what state |
|---|---|---|

## Closeout

| | |
|---|---|
| How the run ended | Complete with limits the operator approved: DC-01 (inside a star, a ray passing several jutting creases shows the nearest one's light) |
| Closeout written | 2026-12-12 23:54 (commit 7545272) |
| Active time | 74 minutes at the operator's answer, about 80 at this writing, against a ceiling of 240 (three-quarter mark 180 never reached); 129 minutes of waiting on the operator taken out |
| Review | 3 of 3 rounds used (one on the product, one confirmation, the reserve). Findings, counted once: 15 from the start in round 1 (4 blockers, 2 of the 15 in checks); round 2: 1 incomplete repair (finding 1), 2 partial repairs of LESS findings (5, 12), 3 side effects of repairs, LESS (2 dev tools, 1 helper and comment); round 3: finding 1's second repair incomplete in a narrower case, and 1 fault in the new check (scale). No regression in the product |
| Release tag | `polyhedra-viewer-v1.0.0`, on the commit after this one |
| Gate | `npm run gate` over the release candidate (the reserve repair's product, daed894): PASSED, 5 members, 32 browser runs, 163.2 s at 21:38. Run again over the closeout commit before the tag; the closing report gives that result |
| Release checks | `npm run release:check`: the release file is the built file (116,138 bytes, sha256 ffff6d33...3419) at 21:43; run again before the tag |
| Usage at finish | 22% weekly (this session's usage log, 23:53); $26.65 metered for the session, which had no subagents; the reviewer's usage is on another service and not counted |
| Build cost | 3 h 24 min elapsed to 23:53, 74 minutes active; 204 API responses, 223,900 output tokens; $26.65 metered (main session, all of Claude's work here). Tables in docs/BUILD.md, "Build cost" |
| Tools installed on the machine | None. The two pinned dev tools went into this build's node_modules; the browsers were already in Playwright's cache |

**Design drift** (`git diff polyhedra-viewer-design-1 -- architecture.md`): DC-01, approved by the operator, adds an R1 reading for stars (D-08), tag `polyhedra-viewer-design-2`. Starting values that moved: the cold first picture target from 3.0 s to 3.5 s (D-07). The status line and the opening of section 7 record the approvals.

**Verified, and how.** R1: geometry unit tests against known counts and closed-form edge lengths for all thirteen; solids-draw in Chromium, Firefox and WebKit (each solid lit, no two alike); star-jutting-light (two pixels); stills of all thirteen looked at by the orchestrator at 960x960, 1280x720 and 412x915. R2: the 30 carried-over browser cases plus star-inside; the camera's way in tested for every solid at 20, 60 and 240 fps (one crossing, no jump). R3: decode test, the seed's own codec giving the same settings for eight addresses, and picture comparisons with the seed's release file (void: identical; studio: 0.4% of cells, the drifting backdrop lights, inferred). R4: one-file and no-webgl2 cases. Planted faults: 4 of 4 caught.

**Not verified, and why.** A real phone or tablet (none here; touch synthetic; speed of the stars and 32-face solids unknown); Safari on Apple hardware; sound in a room (synthetic signal); how the README renders on GitHub.

**Unfinished or uncertain.** The DC-01 limit (would be settled by sampling every jutting crease a segment passes, at a frame-time cost not measured). First selection of a large solid pauses 37 to 130 ms on this machine (more on a phone; settled by precomputing the wall samples at build time). Cold first picture 2.7 to 3.3 s. Two dev tools (dev/fixtures/leds.js, dev/leds/probe.js) not updated for led_n and led_len. star-jutting-light assumes trace scale 1. The studio difference against the seed is attributed to capture timing without a test.

**Waiting on the operator.** Whether to make the repository public and choose a licence; whether this build should replace Platonic Solids Viewer or stay beside it; a row and a section for it in the workspace's CLAUDE.md; a phone check of the stars' speed.

**Since the closeout.** 2026-12-13: release 1.0.1, the family cards (T00 M6, T01 M2). 2026-12-16: the first two questions above decided by DC-02 (MIT, public, a Pages site; beside Platonic Solids Viewer). Still open: the workspace's CLAUDE.md row, the phone check. Later on 2026-12-16: `main` protected on GitHub against force-push and deletion (as Cyberpunk Market's); a row for this build in the workspace's CLAUDE.md, outside this repository; the phone check, reported by the operator on a Pixel 9 Pro XL, word for word: "It works well on the phone." (by hand, nothing measured; T01 M4). Nothing in the list above is still open.
