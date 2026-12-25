---
paths:
  - "src/**"
  - "prisma/**"
  - "scripts/**"
---

# Project layers

Where Mars Workbench's code goes, and how data moves through it. Only this project follows these rules.

## Layers

### Actions and MCP tools

- **Actions** (`src/actions/`): `'use server'`, thin. Each validates with Zod, calls a service, then calls `revalidatePath`.
- **MCP tools** (`src/mcp/tools/`) have the same shape: validate, then call a service, wrapped by `runTool`.
- Pages and layouts read through actions too, never through a service, the DAL or an auth helper. So the action is the one layer between UI and server (ESLint).
- Components may call server actions directly: actions behave like endpoints.
- **Extend before adding**: extend an existing action or route when it can cover the case (`design/reference.md`).
- **One handler per logical operation**, not per UI interaction. A handler can cover several related mutations, and two flows that share a mutation share its handler.
- **API routes** are for webhooks, streaming and third-party callbacks. Everything else is a server action.

### Services

- **Services** (`src/services/`) hold all business logic, with no `'use server'`. An action that needs several DAL calls or conditional orchestration moves it into a service.
- `syncService.ensureSynced` is the single sync entry point every kanban page awaits.
- **Server shapes inputs.** A page's service returns inputs: rows in their DAL shape (narrowed by `select`), server-only aggregates, lookups. It never returns finished UI models or anything about how the page shows them. The page derives its view on the way down (`› Page structure`).

### DAL

- **DAL** (`src/lib/db/`) holds all Prisma queries. Nothing else imports Prisma.
- Route handlers stay thin: they hand off to `src/mcp/` or infrastructure in `src/lib/`, with no business logic or queries of their own.

### Data rules

- **A data rule lives where every write path passes**, never only in the UI, nor in only one of the page's actions and the MCP tools. Its test is an integration test. Where each kind of rule goes:
  - The written row's own state (status, plan, archived) goes in the DAL's `WHERE`, where the check and the write are one statement.
  - A rule over several rows, or one that picks the error, goes in the service. The service may check a `WHERE` rule first to explain it (the MCP tools' errors).
  - An invariant concurrent writes can break is a database constraint.
- Bad: Done cards drag-locked in the UI while `updateTaskStatus` accepts DONE → TODO.
- Good: the forward-only moves in `updateTaskStatus`'s `WHERE`, so every caller inherits them.

### Server-only modules

- `src/services/`, the DAL, the Prisma clients and `src/utils/statsUtils.ts` never reach `'use client'` code. ESLint checks components, hooks and stores; `import type` is fine.
- The rest of `src/utils/` and `src/schemas.ts` are client-safe.

## Component placement

`src/components/` has three layers, decided by imports and checked in order:

1. A component that imports a domain type, enum, schema or DAL row is **domain**. It goes in `domain/<feature>/`, or in `domain/shared/` when two or more features reuse it.
2. The once-rendered app frame (shell, tab bar, sidebar) and the providers are **application**.
3. Everything else, the generic primitives reusable in any app, is **ui**.

Hard rule: nothing in `ui/` imports a domain type.

- Bad: a `WeeklyPointsChip` importing `TaskType` in `ui/`.
- Good: the same chip in `domain/shared/`, composing the generic `Pill` from `ui/`.

## Page structure

The Projects page is the pattern.

- **Route**: it reads its page's data through the read action, shapes it with a pure adapter from `src/utils/` when the page needs one, and renders the page's container (`<Feature>Page`). There is no screen layer.
- **Container**: it takes the rows as props and layers its optimistic writes on top (`useOptimisticTasks`). It owns the rest of the page's state and every write, and provides them through `<Feature>PageContext`.
- **Form modals** close once the revalidated props land (`useModalSubmit`).
- **The components below** take their rows as props and get writes from the context, never as callback props.
- **Derived values** run where all their inputs are, on every render, and never become state.

- Bad: `ProjectDetail` taking 11 props, 8 of them callbacks it only hands on.
- Good: `<ProjectStep step={step} />` calling `scheduleStep(id)` from `useProjectsPageContext()`.

The details are in `design/baseline.md › Architecture Decision`: where a derivation runs, shared and overlay components, frames, the Board's pattern. The one page not on the pattern yet, Plan, moves with Phase 2's Plan week (#173).

## Data & State

- **Local work never touches production** (`.claude/rules/project/workflow.md › Production data`).
- Prefer batch writes (`createMany`, `updateMany`) over per-row loops.
- ACID-critical multi-step writes run in `prisma.$transaction()`. DAL writes take `tx?: Prisma.TransactionClient`.
- Use focused `select` fields unless the full model is needed.
- A schema or entity change updates `design/baseline.md`, and a server action, service or DAL change updates `design/reference.md`, in the same PR.
- One Zustand store per domain at `src/store/<domain>Store.ts` (`settingsStore`, `sidebarStore`), its state kept flat. Stores never fetch or touch the DB: hooks and actions bridge them.

### One-time scripts

One-time scripts (resets, backfills, manual fixes) go in `scripts/one-time/`, outside the build. The first script moves these rules into a README there. Each script:

- parameterizes its identifiers at the top;
- wraps its writes in a transaction;
- includes a sanity-check `SELECT`, and a `ROLLBACK` dry run before `COMMIT`.
