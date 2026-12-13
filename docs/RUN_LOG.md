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
- 20:48, design 1 approved, 19 active minutes

**Waits on the operator.**

- Asked about 20:31, answered by 20:32: the opening questions. Under a minute; nothing
  taken out.
- Asked about 20:47, answered by 20:47:51: the design approval. Under a minute; nothing
  taken out.

## Design changes

| Id | Raised | Agreed item | What | State | Design tag after |
|---|---|---|---|---|---|

None so far.

## Reviews

| Round | When | What was reviewed | Reviewer | Model as reported | Findings | Confirmed | Fixed in |
|---|---|---|---|---|---|---|---|

## Decisions made for the operator

| Date | Decision | Where it is recorded |
|---|---|---|

## Incidents

| Id | When | What happened | What it cost | How it stands |
|---|---|---|---|---|

None so far.

## Resumptions

| When | By | From what state |
|---|---|---|

## Closeout

| | |
|---|---|
| How the run ended | |
| Closeout written | |
| Active time | |
| Review | |
| Release tag | |
| Gate | |
| Release checks | |
| Usage at finish | |
| Build cost | |
| Tools installed on the machine | |

**Design drift** (`git diff polyhedra-viewer-design-1 -- architecture.md`):

**Verified, and how.**

**Not verified, and why.**

**Unfinished or uncertain.**

**Waiting on the operator.**
