# Mars Workbench Agent Guide

The guide every agent session loads (Claude Code imports it through `CLAUDE.md`). It says what the app is, how to run it, and where the rules live (`› Workflow › Where the rules live`).

## Project Overview

A Next.js application centered on a Kanban Period Planner; AI planning goes through Claude over MCP. Deployed on Vercel.

## Tech Stack

- Framework: Next.js 16 (App Router), React Compiler on
- UI: React 19, Tailwind CSS 4, daisyUI 5 with custom themes and an `fx-*` utility layer (`design/design-language/`)
- i18n: next-intl
- State: Zustand
- Database: PostgreSQL (Supabase) + Prisma ORM
- Auth: Supabase Auth (Google OAuth); its OAuth 2.1 Server also authorizes MCP clients
- MCP: `mcp-handler` + `@modelcontextprotocol/server` (v2) — the remote endpoint at `/api/mcp`, where Claude reads planning context and writes plans
- Tests: Vitest (unit, integration against a real Postgres, and component tests in Chromium through browser mode) + Playwright (e2e on the local Supabase stack)
- Icons: Heroicons
- Language: TypeScript

## Project Structure

Directory responsibilities only — for concrete file and component names, read the code.

```text
public/                            # PWA manifest, service worker, icons
prisma/                            # schema.prisma + migrations/
supabase/                          # Local Supabase stack config (Postgres + Auth in Docker)
scripts/                           # Repo checks run in CI; the local stack's setup, seed, and dev and e2e sessions
test/                              # Test helpers — map in test/README.md; unit, integration and component tests sit next to their modules
e2e/                               # Playwright specs: a spec v2 page's journeys, a legacy doc's flows
.claude/                           # Claude Code skills, subagents and their shared context; rules/ holds the rules sessions follow; settings.json and hooks/ hold a reviewer to its job and remind a session of a skill or a review
design/                            # Design docs — index in design/README.md
├── baseline.md                    # The one app-wide baseline: goal, entities, schema, architecture decisions
├── design-language/               # Per-theme visual specs + the shared fx-* skeleton
├── session-log.md                 # A local session's parking lot, wrapped up before its final PR — rules at its top
├── reference.md                   # Lookup tables: server actions, services, DAL
├── specs/                         # One spec per page; legacy.txt lists the ones not in spec v2 yet
├── spike/                         # Spike docs for open questions; archived/ = implemented
└── mockup/                        # Self-contained HTML mockups of designs not yet fully implemented
experiments/                       # Controlled comparisons of ways of working: one folder per question, an instruction and a report per try — README for people, rules in its AGENTS.md
reviews/                           # The owner's code reviews, one file per PR: each comment, its kind and its outcome — README for people, rules in .claude/rules/reviews.md
src/
├── proxy.ts                       # Route protection (Supabase session check)
├── app/                           # App Router routes, api/mcp/ and its OAuth metadata, the Design Console (design/)
├── i18n/                          # next-intl request config + en.json (all user-facing copy)
├── generated/prisma/              # Generated Prisma client (gitignored)
├── actions/                       # ALL server actions ('use server')
├── services/                      # ALL business logic (no 'use server')
├── mcp/                           # MCP server, thin like actions/
│   ├── tools/                     #   one file per tool: schema + annotations → service
│   ├── prompts/                   #   LLM-facing text: server instructions, tool descriptions
│   └── middleware/                #   identity (auth) + result/error shaping (runTool)
├── store/                         # Zustand stores, one per domain
├── hooks/                         # Store ↔ server-action bridges
├── types/                         # Shared domain types
├── utils/                         # Domain helpers (client-safe, except statsUtils.ts)
├── schemas.ts                     # All zod schemas
├── lib/                           # Infrastructure only: prisma.ts, supabase/, auth/, db/ (DAL)
└── components/                    # Three layers (Component placement in .claude/rules/project-layers.md)
    ├── ui/                        # Design-system primitives only — zero domain imports
    ├── application/               # App frame + providers (shell, tab bar, sidebar, contexts)
    └── domain/                    # All business components — shared/ + one folder per feature
```

## Workflow

### Session start

Read the design docs only when the task involves logic, data or new flows; skip them for pure styling, copy or UI-only tweaks.

- `design/baseline.md`: schema or entity changes
- `design/specs/<feature>.md`: behaviour changes or additions
- `design/reference.md`: server action, service or DAL changes
- `src/app/design/scenarios/<feature>/`: the feature's screen states
- the task's GitHub issue: what is decided and what is still open (`.claude/rules/issues-and-prs.md › Issues`)

Next.js APIs outrun training data. Before using a routing, caching, server-action or `next.config` API you haven't checked for this version, read its page in `node_modules/next/dist/docs/`, the docs of the installed version.

A fresh checkout runs one of these:

- **Everything**: `node scripts/setup.mjs` installs the npm `package.json` pins, writes `.env.local`, runs `npm install`, then starts the local Supabase stack with migrations and seed. In a cloud container it starts Docker first.
- **No database and no signed-in page needed**: `node scripts/setup.mjs --no-db` stops after the install.

Every machine runs the npm that `package.json` pins (`devEngines`), as CI and Vercel do, so the lockfile reads the same everywhere. When npm stops with `EBADDEVENGINES`, run `node scripts/setup.mjs`, then rerun the command.

`npm run dev:session` signs in as the seeded dev user without Google.

### Where the rules live

`paths:` at the top of a file in `.claude/rules/` lists the files its rules are for. The rules every session needs are in the files there with no `paths:`. Claude Code loads them when the session starts:

- `.claude/rules/owner.md`: how a session talks with the owner
- `.claude/rules/issues-and-prs.md`: issues, branches, pushes, merges and PR descriptions
- `.claude/rules/workflow.md`: when to write a spike, how UI is made, and when each subagent runs

A rule that only one kind of file needs lives in a file in `.claude/rules/` with `paths:`, or in a doc beside that kind of file. Read it before you edit:

| Before you edit… | Read first |
| --- | --- |
| code (`.ts`, `.tsx`, `.mts`, `.mjs`, `.css`) | `.claude/rules/code-style.md` and `.claude/rules/project-code.md` |
| anything in `src/`, `prisma/` or `scripts/` | `.claude/rules/project-layers.md`: where code goes, data rules, page structure |
| a test (`*.unit.test.ts`, `*.int.test.ts`, `*.component.test.tsx`, `e2e/`, `test/`) | `.claude/rules/tests.md` and `.claude/rules/project-tests.md` |
| a spec (`design/specs/`) | `.claude/rules/specs.md` and `.claude/rules/project-specs.md` |
| a spike (`design/spike/`) | `.claude/rules/spikes.md` |
| a mockup (`design/mockup/`) | `.claude/rules/mockups.md` |
| the Design Console: scenarios, gallery (`src/app/design/`) | `src/app/design/README.md` |
| an experiment (`experiments/`) | `experiments/AGENTS.md` |
| `reviews/`, or addressing the owner's review on a PR | `.claude/rules/reviews.md` |
| themes, `globals.css`, visual patterns, how user-facing copy reads | `design/design-language/README.md` and `design/design-language/principles.md` |
| how a page's data flows from server to client | `design/baseline.md › Architecture Decision` |
| a rule, to add or change one | `.claude/rules/adding-a-rule.md` |
| any doc (a `.md` file) | `.claude/rules/doc-style.md`: Claude Code loads it on its own only when a session edits a doc or reads one in a subfolder, so read it before writing a doc |

### Where built UI shows

The Design Console shows all built UI with the real components and pinned data: `npm run dev`, then `http://localhost:3000/design`. It needs no database and no sign-in.

- **Where to look**: the gallery at `/design`, tabbed by layer, and the scenario pages at `/design/scenarios/<feature>`. Select a tab with `getByRole('tab', {name})`.
- **The theme** is set by `data-theme` on `<html>`: `mars-dark`, `mars-light` or `p5-dark`.
- **A new or changed scenario tab or play step, or a change to how overlays stack,** needs a browser check too (`.claude/rules/workflow.md › UI Workflow`).
- **A bug seen only on a device** (iOS, WebKit, the installed app): ask the owner for a screenshot or recording before trying headless Chromium.

### Shared harness

`mars-harness` holds the files projects share, at the same paths. `.claude/harness-version` names the last synced commit. The app's facts go here or in `.claude/rules/project-*.md`, never in a shared file. For 「同步 harness」, follow [its README](https://github.com/Marsuu1994/mars-harness#readme).

### Production data

- **Local work never touches production.** `.env.local` points at the local Supabase stack, and `next dev` and the local scripts refuse any other database or Supabase URL.
- Production credentials live only in `.env.prod`. `npm run db:deploy:prod` uses them, and a session runs it only when the owner asks.

## Documentation Style

Every doc follows `.claude/rules/doc-style.md`: the rules, each with an ID, and which of them a script checks.

## Commands

```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run lint         # ESLint (CI)
npm run typecheck    # tsc --noEmit (CI; needs the generated Prisma client)
npm run knip         # Unused files, exports and dependencies (CI; config in knip.jsonc)
npm run format       # Format all code with Prettier
npm run format:check # Verify formatting (CI)
npm run check:themes # Every theme declares the same CSS variables, and no keyframe mixes a colour from a variable (CI)
npm run check:review-log  # Every owner review on a PR has its entry in reviews/ (CI; GITHUB_REPOSITORY and PR_NUMBER locally)
npm run check:mockup-links  # Every mockup a PR changes is linked from its description (CI; same env)
npm run check:spec   # Every item in a spec v2 doc is held by a test that names it, and no legacy doc grows (CI); `-- --list <page>` lists each item's tests
npm run check:duplicate-types  # No type under src/ repeats another's shape (CI; needs the generated Prisma client)
npm run e2e:timing -- <report.json>  # Each e2e spec's time per project, from Playwright's JSON report (CI job summary)
npm run check        # The eight static checks to run before a push (CI)
npm run check:docs   # Every doc follows .claude/rules/doc-style.md (CI)
npm run brief:doc-review  # The brief for a doc-reviewer round (.claude/agents/doc-reviewer.md)
npm run check:doc-review  # A PR that changes a rule doc says doc-reviewer passed it (CI; PR_BODY locally)
npm run check:doc-growth  # A doc past main's word budget has the owner's approval (CI; PR_BODY locally)
npm test             # What to run before a push: test:coverage, then test:component
npm run test:unit    # Unit tests only, no database
npm run test:component  # Component tests only, in Chromium (CI)
npm run test:coverage  # Unit + integration, failing below the coverage floors (CI)
npm run test:e2e     # Playwright on the local stack, each test as its own user, both widths (CI); reuses a running dev server
npm run up           # One-click start: setup, then the dev server (fresh checkout or any day)
npm run setup        # .env.local, npm install, db:setup — no dev server (`-- --no-db` stops after install)
npm run db:setup     # Start the local Supabase stack, migrate, seed (safe to rerun)
npm run db:reset     # Wipe the local stack, migrate, seed
npm run db:stop      # Stop the local stack (data kept)
npm run dev:session  # Sign in as the seeded dev user: Playwright storageState + Cookie header
npm run db:deploy:prod  # Apply migrations to production (.env.prod) — only when the owner asks
npx @modelcontextprotocol/inspector --cli http://localhost:3000/api/mcp --transport http --method tools/list  # MCP smoke test (or drop --cli for the UI)
npx prisma studio
npx prisma migrate dev  # Against the local stack, like every Prisma command but db:deploy:prod
npx prisma generate
```
