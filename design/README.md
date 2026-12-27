# Design Docs

Centralized design documentation for Mars Workbench. Code is organized layer-first under `src/` (`actions/`, `services/`, `utils/`, and `components/` with its `ui/` · `application/` · `domain/` layers); the design source of truth lives here.

## What Lives Where

| Path | Purpose |
| --- | --- |
| `design/baseline.md` | The one app-wide design baseline: goal, implemented features, entities, full Prisma schema, architecture decisions. |
| `design/design-language/` | Per-theme visual specs (`mars-dark` · `mars-light` · `p5-dark`, one md per theme) and the table of `fx-*` utilities. The rules for colour, type and motion are in `.claude/rules/common/design.md` and `.claude/rules/project/design.md`. The owner's Principles every design is judged by are in `.claude/rules/common/principles.md`. |
| `design/session-log.md` | A local session's parking lot for notes and ideas, wrapped up into issues, a spike or the docs before the session's final PR. |
| `design/reference.md` | Lean lookup tables for server actions, services, and DAL functions. |
| `design/specs/` | One spec per page. How a spec is written: `.claude/rules/common/specs.md` and `.claude/rules/project/specs.md`. |
| `design/spike/` | Point-in-time proposals for open questions; lifecycle and shape in `.claude/rules/common/spikes.md`. Implemented spikes move to `design/spike/archived/`. |
| `design/mockup/` | Self-contained HTML mockups of designs **not yet built** (`.claude/rules/common/mockups.md`). |
| `/design` (in-app) | The Design Console (`src/app/design/README.md`): a component gallery tabbed by layer, and scenario pages with real page components and fixture data. It is the screen-level source of truth. |
