---
owns: [architecture.md, AGENTS.md, CLAUDE.md, docs/GOVERNANCE.md, docs/RUN_LOG.md,
       .gitattributes, .gitignore, .githooks/**, plans/README.md]
---

# Plans

Small mode: two plans, one implementer (the orchestrator). Status lives in each plan's
frontmatter. RUN, above, owns the run's own files; only the orchestrator edits them.

| Plan | Delivers | Needs |
|---|---|---|
| [T00-build](T00-build.md) | The product: the viewer's copy grown to thirteen solids, its checks, its planted faults | the design approval |
| [T01-release](T01-release.md) | The release file, the README, the build page, the screenshots, the notices; since DC-02 the licence and the Pages workflow | T00 |

Order: `T00 -> T01`.
