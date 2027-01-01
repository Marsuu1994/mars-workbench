# Baseline Design

The one app-wide baseline: the product's goal, its entities and schema, and the architecture decisions with their reasons. Implementation detail lives in the code and `design/reference.md`.

## Goal

A tool to plan and track tasks within defined periods (e.g., weekly). It visualizes task progress on a kanban board, helping users understand what's done, what's still to do, and what's been missed. Authentication via Supabase Google OAuth identifies users and gates access to features, enabling per-user data isolation (each user sees only their own plans, projects, and tasks).

## Features

### Implemented

1. **Kanban board** — Two columns (Todo · Done) displaying task instances for the active plan; work in progress stays in Todo. Todo runs one-offs first, then habits, then project steps; Done puts the most recently finished first. Above the columns, a row of day rings, Monday to Sunday, shows how much of each day's planned work is done; pressing a day opens the list of what was finished that day. A Todo card is finished in two presses, the card and then its ✓ Complete, and flies into today's ring. On mobile the board is Todo alone, and finished cards leave it for today's list. Cards are kind-first: each opens with its kind (habit, project step, one-off) in a fixed colour — a step names its project instead, and a one-off shows its quadrant — then the title, its description, and the kind's signal. No card shows a size or points. A habit's signal is its week: one dot per instance in order, filled when done, with the card's own dot ringed. A step's is its project's path: one segment per step, filled when done, with the card's own step outlined.
2. **Moves** — A task only moves forward, by a press: ↑ Todo takes it from the backlog into Todo, and ✓ Complete finishes it. The card moves before the server answers, and goes back if the save fails.
3. **Plan creation** — User creates a weekly plan by selecting task templates. First-time users create new templates; returning users can load templates from their last plan, and keep or let go last week's unfinished one-offs and project steps (a step let go returns to its project).
4. **Task templates** — Reusable blueprints with title, description, and size (`TaskSize` enum: XS/S/M/L/XL). Type and frequency are configured per-plan in PlanTemplate.
5. **Auto-generation** — After plan creation, generate all necessary task instances. Daily tasks are regenerated each day.
6. **Daily status recompute** — On the first page load each day, expire unfinished daily tasks from earlier days and generate today's daily tasks. Idempotent. See the **Shared** flows in `design/specs/shared.md`.
   - Every kanban page (board, priorities, projects, plan create/edit) and the app's sidebar and dock await the shared `syncService.ensureSynced` entry point.
7. **Standardized sizing** — Tasks use a `TaskSize` enum (XS=1pt, S=2pt, M=3pt, L=5pt, XL=8pt) mapped to fibonacci points via `SIZE_TO_POINTS`. Points are denormalized on Task at creation time for efficient DB aggregation. Template/ad-hoc modals use a full-width pill toggle selector (XS|S|M|L|XL) with effort hint text and L/XL split warning. Aggregates over points use the denormalized `points` column directly.
8. **Missed daily tasks expire** — a daily task not done by the end of its day expires; the habit's week dots show that day as an empty dot.
9. **Risk level visualization** — switched off in Phase 1: cards carry no risk badge, border or clock threshold until per-kind rules return (#174).

10. **Ad-hoc tasks** — One-off tasks (e.g. file tax report, get sinus CT) not tied to templates. Never expire, exist independently of plans. Created on the priority matrix — by the user or by Claude over MCP — and reach the board only when the user tracks them; carried over from previous plans.

### Implemented: V2

1. **Mobile Kanban + PWA app** — PWA manifest, service worker, mobile board layout, bottom tab bar dock, safe-area insets for iOS/Android standalone mode.
2. **Workspace sidebar** — Kanban workspace nav (Board/Plan). Board disabled with tooltip when no active plan; Plan shows "New" nudge badge. Edit Plan button removed from board header (Plan entry in sidebar).
3. **Backlog** — Holds template-generated task instances (`status = BACKLOG`) before the user pulls them onto the board with ↑ Todo (`BACKLOG → TODO`). See **Backlog** in `design/specs/board.md` and the Board scenarios at `/design/scenarios/board`.
   - Desktop shows a collapsible right-edge panel; mobile, a bottom sheet opened from a peeking "Backlog" pill.
   - One habit's tasks, or one project's steps, wait as one group: a card showing the next task, on a thin pile of the rest. A project's pile opens into its queue, where each step has its own ↑. So a heavy week reads as a few cards.
   - The card is the board's own card for the group's next task, so it reads the same before and after the pull, and `↑ Todo` pulls it on both widths.
   - The day rings count board tasks only, never the backlog.
4. **Priorities page (Eisenhower matrix)** — Full-page 2×2 priority matrix at `/kanban/priorities` (sidebar item + mobile dock tab) for organizing one-off `AD_HOC` tasks by urgency and importance. See the **Priorities** flows in `design/specs/priorities.md` and the Priorities scenarios at `/design/scenarios/priorities`.
   - A task's place is `Task.quadrant`. Unassigned tasks are `BACKLOG` with `planId = null`.
   - Cards drag freely between quadrants (reprioritize).
   - Every card has a "Move to" chooser: a send-button popover on desktop, a bottom sheet on mobile. It tracks the task into the current ACTIVE plan (`BACKLOG → TODO`), or completes it in place (`→ DONE`).
   - A task completed in place is linked to the active plan when one exists, so the points count for the week; otherwise `planId` stays null. There is no confirm, but a 5 s undo toast.
   - Quadrant "Add" buttons reuse the ad-hoc task modal to create matrix tasks. Board-side ad-hoc creation is removed.
   - Deselecting an ad-hoc task from a plan returns it to the matrix. DONE tasks stay linked, to preserve point history.
5. **Dump page** — Friction-free brain dump at `/kanban/dump` (sidebar item + 5th mobile dock tab). See the **Dump** flows in `design/specs/dump.md` and the Dump scenarios at `/design/scenarios/dump`.
   - Plain-text entries (noise, negatives, ideas) save in one action with zero decisions: an auto-growing IME-safe composer, ⌘/Ctrl+Enter to dump.
   - The reading view is a day-grouped, newest-first feed with cursor-based infinite scroll and a 6-line clamp.
   - Deliberately storage-only in V1: no tags, no categories, no LLM processing; append-only. `DumpEntry.isProcessed` is reserved for a future LLM batch-processing flow (TBD).
6. **Projects** — a goal plus an ordered path of steps (at most 50) that never expire. They have their own Projects page (`/kanban/projects`, a sidebar item and dock tab before Plan). See `design/specs/projects.md` and the Projects scenarios at `/design/scenarios/projects`.
   - Steps go onto the week one at a time, from the Projects page, the plan form's carry-over or Claude, and move across the board like any task.
   - A project whose steps are all done shows "All steps done" until the user archives it.
7. **Plan with Claude (MCP)** — Claude, connected to `/api/mcp` as a custom connector, reads and writes the week. See `design/specs/mcp.md`.
   - It reads the planning guide and the week: plans, habits, projects with their paths, and the matrix's one-offs.
   - Once the user approves the list of changes, Claude creates or patches the plan, edits habits, and creates or patches projects, marking their steps done too.
   - It adds one-offs to the matrix, completes them or moves them between quadrants, never onto a week.
   - Once the user asks and approves the exact text, Claude saves their words to the dump as one entry.

### Auth

- Sign-up / login via Google OAuth (Supabase Auth), migrated from local PostgreSQL to Supabase and deployed on Vercel.
- Route protection — unauthenticated users are redirected to login; authenticated users are redirected away from `/auth/login`.
- Collapsible app sidebar with sign-out flow (states in the `/design` gallery's Application tab; login + settings in `/design/scenarios/auth`).
- Theme preference — the user picks one of three themes in the Settings overlay (`design/specs/auth.md › Theme`).
  - The themes: `mars-light` ("Sora light"), `mars-dark` ("Sora dark", default for new users), `p5-dark` ("P5 dark", per the Calling Card proposal).
  - Persisted in an SSR-readable cookie: no DB schema change, and the root layout stamps `data-theme` server-side so there is no theme flash.
  - Explicit choice only: no time- or system-preference auto-switching.

Open work lives in the repository's [issues](https://github.com/Marsuu1994/mars-workbench/issues).

## Entities

- **User** — a Mars Workbench user who authenticates via Google OAuth. No additional schema required — Supabase Auth manages user records internally; app tables reference `auth.users` via `userId`.
- **Plan** — A time-boxed container (e.g., one week) that groups task templates, their generated task instances, and/or Ad-hoc tasks. Only one plan can be active at a time. After the period ends, it becomes `PENDING_UPDATE` and serves as a template for the next plan.
- **TaskTemplate** — A reusable blueprint defining what kind of task to generate (title, description, size). Shared across plans. Editing a template does not affect already-generated Task instances. Size is a standardized measurement of effort using the `TaskSize` enum, mapped to fibonacci points via `SIZE_TO_POINTS`:
  - XS (EXTRA_SMALL): 1 point, ~1 hour of effort
  - S (SMALL): 2 points, ~2 hours of effort
  - M (MEDIUM): 3 points, ~3 hours of effort
  - L (LARGE): 5 points, ~5 hours of effort. UI shows a warning hint suggesting the user consider splitting into smaller tasks, but does not prevent selection.
  - XL (EXTRA_LARGE): 8 points, ~8 hours of effort. UI shows a warning hint suggesting the user consider splitting into smaller tasks, but does not prevent selection.

- **PlanTemplate** — Join table linking a plan to its selected task templates, also indicates the type(daily, weekly) and frequency of generation.
- **Task** — A concrete instance generated from a template or user defined Ad-hoc tasks. This is what appears on the board and moves between its columns.
  - Daily task: has `forDate`, generated each day by daily sync
  - Weekly task: has `periodKey`, generated once at plan creation
  - Ad hoc task: can be generated anytime as needed, does not expire with time, does not associate with any task template, optional for associated with a plan. Lives on the priority matrix (`quadrant`, `planId = null`) until tracked onto the board
  - Project step: one step of a Project (`type = PROJECT`, `projectId` set, no template). Follows the ad-hoc lifecycle: off the week it has `planId = null`, it never expires, the next plan carries it over or returns it, and once DONE it keeps its plan link. `instanceIndex` is its 1-based step number.
- **Project** — A goal plus an ordered path of steps (Tasks with `type = PROJECT`). It has a title and an optional goal, and no size or points of its own: its steps carry them. Projects are only ever archived (by the user), never hard-deleted. "All steps done" is derived from the steps and is not stored.
- **DumpEntry** — One dumped plain-text note (noise, a worry, an idea). Append-only in V1 — no edit, no delete, no categorization. `isProcessed` (default false, never surfaced in the UI) is reserved so a future LLM batch-processing job can mark entries it has handled.

## Schema

### Plan

```prisma
model Plan {
  id           String         @id @default(uuid())
  userId       String
  periodType   PeriodType
  periodKey    String         // ISO week key, e.g. "2026-W06"
  description  String?
  status       PlanStatus
  lastSyncDate DateTime?      // Date-only. Tracks last daily sync to skip redundant runs.
  createdAt    DateTime       @default(now())
  updatedAt    DateTime       @updatedAt
  mode         PlanMode     @default(NORMAL)
}

enum PeriodType {
  WEEKLY     // Only supported type for MVP
}

enum PlanMode {
  NORMAL     // Generate daily tasks on weekdays only (skip weekends)
  EXTREME    // Generate daily tasks every day including weekends
}

enum PlanStatus {
  ACTIVE          // Current plan
  PENDING_UPDATE  // Period ended, available as template for next plan
  COMPLETED       // Archived after new plan is created
}

// Constraints:
// - userId references auth.users (Supabase Auth)
// - At most one ACTIVE or PENDING_UPDATE plan per user
```

### TaskTemplate

```prisma
model TaskTemplate {
  id          String       @id @default(uuid())
  userId      String
  title       String
  description String       // Detailed description; Claude reads it over MCP when planning
  size      	TaskSize
  isArchived  Boolean      @default(false)  // Future: soft-delete
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt
}

enum TaskSize {
	EXTRA_SMALL    // 1 point
	SMALL					 // 2 points
	MEDIUM				 // 3 points
	LARGE					 // 5 points
	EXTRA_LARGE    // 8 points
}

// SIZE_TO_POINTS mapping (canonical, used across the codebase):
// { EXTRA_SMALL: 1, SMALL: 2, MEDIUM: 3, LARGE: 5, EXTRA_LARGE: 8 }
// Points are always derived from size via this mapping at task creation time.

// Constraints:
// - userId references auth.users (Supabase Auth)
```

### PlanTemplate (join table)

```prisma
model PlanTemplate {
  id         String   @id @default(uuid())
  planId     String
  templateId String
  type       TaskType
  frequency  Int      // Frequency of task instance generation
  createdAt  DateTime @default(now())

  plan     Plan         @relation(fields: [planId], references: [id])
  template TaskTemplate @relation(fields: [templateId], references: [id])
}

enum TaskType {
  DAILY
  WEEKLY
  AD_HOC
  PROJECT   // A project step (own migration: a new enum value can't be used before it commits)
}

// Constraints:
// - UNIQUE(planId, templateId)
```

### Task

```prisma
model Task {
  id            String       @id @default(uuid())
  userId        String       // Owner. Denormalized onto Task so ad-hoc tasks (planId = null) remain user-scoped without a plan to join through.
  planId        String? 		 // Optional for Ad-hoc tasks
  templateId    String? 		 // Optional for Ad-hoc tasks
  title         String
  description   String?
  type          TaskType
  size        	TaskSize
  points        Int          // Derived from size at creation time via SIZE_TO_POINTS mapping. Denormalized for efficient aggregation queries.
  status        TaskStatus
  forDate       DateTime?    // Set for daily tasks (the date this task is for)
  periodKey     String?      // Set for weekly tasks (e.g. "2026-W06")
  quadrant      PriorityQuadrant? // Set for AD_HOC tasks only — Eisenhower quadrant on the priority matrix
  instanceIndex Int          // 1..frequency; for PROJECT tasks, the 1-based step number within the project
  projectId     String?      // Set for PROJECT tasks only
  createdAt     DateTime     @default(now())
  updatedAt     DateTime     @updatedAt
  doneAt        DateTime?

  plan     Plan?         @relation(fields: [planId], references: [id])
  template TaskTemplate? @relation(fields: [templateId], references: [id])
  project  Project?      @relation(fields: [projectId], references: [id], onDelete: NoAction) // No cascade: done steps carry points history
}

enum TaskStatus {
  BACKLOG   // Not yet on the board: template instances staged in the backlog, AD_HOC tasks on the priority matrix
  TODO
  DOING     // No longer written since the board went to Todo · Done (DOING tasks were migrated to TODO); dropped in Phase 2 cleanup
  DONE
  EXPIRED
}

enum PriorityQuadrant {
  DO_FIRST     // Urgent & Important
  SCHEDULE     // Important, not urgent
  SQUEEZE_IN   // Urgent, not important
  MAYBE_LATER  // Neither urgent nor important
}

// Constraints:
// - userId references auth.users (Supabase Auth)
// - INDEX(userId, status) — idx_tasks_user_id_status
// - Daily tasks: UNIQUE(planId, templateId, forDate, instanceIndex)
// - Weekly tasks: UNIQUE(planId, templateId, periodKey, instanceIndex)
// - DAILY and WEEKLY tasks: planId is required (NOT NULL)
// - AD_HOC tasks: templateId is null, planId is optional(NULL = on the priority matrix, not on the board), forDate and periodKey are both null, instanceIndex = 1
// - AD_HOC tasks do not expire
// - quadrant is set for AD_HOC tasks only (null for DAILY/WEEKLY)
// - Exactly one of forDate or periodKey must be set for DAILY and WEEKLY tasks
// - BACKLOG means "not yet on the board" for every type. Template-generated instances (DAILY, WEEKLY)
//   are created as BACKLOG in the plan's backlog and move to TODO when pulled onto the board.
//   AD_HOC tasks are created as BACKLOG on the priority matrix (planId = null) and move to TODO
//   when tracked ("Track This Week") or straight to DONE when completed from the matrix (planId filled
//   with the active plan when there is one, otherwise left null); detaching from a plan resets them to
//   BACKLOG. Otherwise status changes only when a task crosses the BACKLOG↔board boundary — carry-over
//   between plans re-points planId only.
// - PROJECT tasks: projectId is required, templateId / forDate / periodKey /
//   quadrant are null, planId is optional (null = not on any week). They do not expire, and they carry over
//   or return like AD_HOC tasks; returning sets planId = null and BACKLOG and keeps the instanceIndex.
//   instanceIndex stays contiguous (1..n) per project, at most 50 steps: adding appends n + 1, deleting
//   moves later steps up one, and a move (a drag on the Projects page or Claude's update_project) puts
//   the step right before another and renumbers the whole path by position in one transaction — a done
//   step keeps its place in the path, though its number can shift when a step moves across it.
//   uq_task_daily / uq_task_weekly include templateId, which is NULL for steps, so renumbering never
//   collides.
// - INDEX(projectId, instanceIndex) — idx_tasks_project_id_instance_index
```

### Project

```prisma
model Project {
  id         String   @id @default(uuid()) @db.Uuid
  userId     String   @map("user_id") @db.Uuid
  title      String
  goal       String?
  isArchived Boolean  @default(false) @map("is_archived") // Set and cleared by the user only (Archive / Unarchive)
  createdAt  DateTime @default(now()) @map("created_at") @db.Timestamptz
  updatedAt  DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz

  tasks      Task[]   // Its steps, ordered by instanceIndex

  @@map("projects")
}

// Constraints:
// - userId references auth.users (Supabase Auth)
// - Never hard-deleted (no cascade from tasks)
// - "All steps done" = at least one step and every step DONE; derived in the UI, not stored
```

### DumpEntry

```prisma
model DumpEntry {
  id          String   @id @default(uuid()) @db.Uuid
  userId      String   @map("user_id") @db.Uuid
  content     String   // Plain text, ≤ 10,000 chars (trimmed)
  isProcessed Boolean  @default(false) @map("is_processed") // Reserved: a future LLM batch-processing job marks entries it has handled
  createdAt   DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt   DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz

  @@index([userId, createdAt, id], name: "idx_dump_entries_user_id_created_at_id")
  @@map("dump_entries")
}

// Constraints:
// - userId references auth.users (Supabase Auth)
// - createdAt is Timestamptz(3) (ms): the feed cursor round-trips it through a JS Date,
//   so sub-ms storage would break the cursor's equality tiebreaker at page boundaries
// - Feed pagination: (createdAt, id) DESC keyset; the wire cursor is an opaque
//   base64url token minted/decoded only by dumpActions
// - Append-only in V1: no edit, no delete; isProcessed is never surfaced in the UI
//   (an index for the future batch job is added when that flow is designed, not speculatively)
```

## Architecture Decision

* Uses **Server Actions** for mutations and for reads: a page or layout calls a read action, which calls a service — never a service, the DAL or an auth helper itself (ESLint), so the action is the one layer between UI and server. No REST API routes — besides the auth callback, Route Handlers serve only MCP: `/api/mcp`, the endpoint external AI clients (Claude) call with a Supabase OAuth access token, and its protected-resource metadata under `/.well-known/`. Inputs are validated at the boundary with **Zod** schemas.
* **Server shapes inputs, the client derives the view** — a page's service returns the minimal, serializable inputs its screen needs: rows in their DAL shape (narrowed by `select`), server-only aggregates, lookups; never finished UI models. A pure adapter in `src/utils/` derives the UI shape, and derived data never becomes state. The Board is the pattern today:
  - `fetchBoard` returns `{plan, tasks, progress, projects}`, and the route passes it straight to `BoardPage`.
  - `BoardPage` is the page's container (the top-level client component that owns the interaction). It takes `tasks` from the server as props and layers its optimistic writes on top (`useOptimisticTasks`, built on React's `useOptimistic`): each write is a transition whose change applies until the revalidated props carry it, and a failed or thrown write rolls back only itself. It derives the cards with `toBoardCards(localTasks, {plan, projects})`, and the backlog's groups from them with `toBacklogSections`.
  - The cards render into layout frames through `children` (`<BoardColumn count={todoCards.length}>{renderTodo()}</BoardColumn>`), so frames take no model props and presentational components take exactly the model they render.
  - Rejected: `fetchBoard` returning finished card models that the client keeps as state, with a move handler patching every sibling card's dots by hand.
  - Every page but Plan follows the page structure below; the Plan page waits for Phase 2's Plan week, which is built on it (#173).
* **Page structure** (`.claude/rules/project/layers.md › Page structure`; the Projects page is the reference)
  - **Where a derivation runs** comes first: in the lowest layer that holds all of its inputs and sits downstream of the last thing that changes them, computed on each render and never kept as state. A derivation from server data alone — the week to show when there is no plan, a form's initial selections — runs in the route, through a pure adapter in `src/utils/`. One that reads rows the client patches optimistically, or client state (the URL, the open modal, a drag), and feeds many components runs once in the container (`toBoardCards`: each habit line's week of dots and each project's path, over every task on the board). One that needs only the rows a component is given runs in that component (`ProjectCard` → `summarizeProject(steps)`). An optimistic write patches rows only, so whatever is derived from them has to be recomputed downstream of it.
  - The route reads the page's data through its read action, shapes it with the page's adapter when there is one, and renders the container; there is no screen layer. Services return raw inputs and know nothing of how a page shows them.
  - The container (`<Feature>Page`, client) owns the page's client state — the rows' optimistic layer, URL state, the open modal, popovers and toasts — and every write, and renders the page's own chrome. It provides the writes, navigation and page-wide values (`activePlanId`) as `<Feature>PageContext`, read with `use<Feature>PageContext()`.
  - Feature components take their rows, or what the container derived for them, as props and never a callback; everything else comes from the context.
  - Props only: presentational components (`TaskCardFace`), `domain/shared/`, `ui/`, and the overlays the container renders itself (modals, sheets, toasts) until the config-driven modals land (#165).
  - A component takes `children` only when it is a layout frame with parts of its own (`BoardColumn`'s header and count) or adds behavior of its own (the backlog's open state); no slot-only frames.
  - The Design Console renders the container in a page's scenarios, passing raw fixtures through the page's adapter where the route does; a gallery specimen of a feature component renders inside a context of inert handlers.
* **The server re-render is the refresh** — every write revalidates, and the action's response re-renders the current page; there is no client cache library (React Query, Zustand and Jotai were weighed in `design/spike/archived/mutation-layer.md`). To keep that cheap, a page's loader reads in parallel after its one sync read (the board: two database round trips), and a hot single-row write is one `UPDATE`. Pages visited in the last 60 s come back from the client router cache (`staleTimes.dynamic`), which every revalidating write empties. A form modal stays pending until the page's revalidated props have landed, then closes (`useModalSubmit`), so the list behind it never shows its old data. Closing it inside the action's transition instead, on React's own pending state, hung on Next 16.2.9 (vercel/next.js#98303) and works since 16.4.3; the config-driven modals take it up (#165).
* Ad-hoc tasks are not associated with any TaskTemplate.  They are optionally associated with a plan (planId = null means unassigned backlog).
* **Size system** — `TaskSize` enum (EXTRA_SMALL → EXTRA_LARGE) replaces free-form integer points. Points are derived from size via `SIZE_TO_POINTS` constant and denormalized on the Task record at creation time. This keeps the raw SQL `SUM(points)` aggregation unchanged while the user-facing input is now a constrained enum. `TaskTemplate` stores only `size` (no `points` column); `Task` stores both `size` and `points`.
* **Size UI** — Task cards and template items display a shared `SizeChip` component (neutral chip: `M·3` — green belongs to the habit kind). Template and ad-hoc creation modals use a full-width pill toggle selector with effort description text ("~3 hours of effort") and a warning hint for L/XL sizes. Client-safe enums (`TaskSize`, `SIZE_TO_POINTS`, `SIZE_LABELS`, `SIZE_EFFORT`) live in `src/utils/enums.ts` for use in `"use client"` components; server-side code uses `src/utils/sizeUtils.ts`.
* **Projects are their own table; steps are `PROJECT`-typed Tasks**.
  - A step's lifecycle is the one-off's, which the code already implements: it skips end-of-week expiry, links to a plan, and is unlinked when not carried over.
  - Reusing `TaskTemplate` was rejected: every template read, write and stat path would need a kind filter.
  - A separate step table was rejected: it would store each step twice and keep two statuses in sync.
  - Step order reuses `instanceIndex` rather than a mostly-NULL `position` column. Renaming the Prisma field to something neutral is left to Phase 2 cleanup.
* **Kind is derived from `TaskType`** — habit = `DAILY` / `WEEKLY`, project step = `PROJECT`, one-off = `AD_HOC`. There is no kind column. Each kind has one fixed colour (habit success, project step secondary, one-off info); warning and error stay free for per-kind risk.
* **LLM-assisted plan creation is deprecated; AI planning goes through Claude over MCP only** — the in-app flow (an OpenAI-drafted plan approved in a chat modal) and its `chats` / `messages` tables were removed, so the app has no LLM dependency of its own.
* **Local development runs on a local Supabase stack, never production** — the Supabase CLI runs Postgres and Auth in Docker (`supabase/config.toml`), with Auth set up like production's: Google sign-in, the OAuth server, Site URL `localhost:3000`. Prisma still owns the schema, and a seed writes a dev user's week through the services. `.env.local` points at the stack, and `next dev` and the local scripts refuse any other database or Supabase URL; production credentials live only in `.env.prod`, read by `npm run db:deploy:prod`. Rejected: a plain local Postgres with production Auth (local sign-ins and OAuth clients would still land in production, and agents and tests could only sign in through a dev-only auth bypass in production code), and a hosted dev project (one database shared by the owner, agent sessions and CI). Vercel previews still use production.
* **Tests run against a real database, not mocks**. Conventions: `.claude/rules/common/tests.md` and `.claude/rules/project/tests.md`.
  - Vitest unit tests cover the pure functions. Integration tests cover the services and `/api/mcp`, against a Postgres of their own. Each has a fresh user and a frozen clock, in UTC and Los Angeles time.
  - Component tests render a page's parts in Chromium, with the server actions mocked.
  - Playwright e2e runs on the local stack: every page, every Design Console tab and the key journeys, one e2e spec per spec doc. Each test is its own fresh user seeding only what it reads, at desktop and mobile width, in parallel.
  - CI runs every layer on every push, with coverage floors on utils and on services + DAL.
  - Agents leave most UI checks to CI and the owner, and delegate a needed browser check to the `ui-verifier` subagent.
  - Rejected: mocking the DAL or Prisma, so the tests don't assert call shapes that refactors break or miss query bugs. Visual regression waits until Phase 2's UI settles.
* **Dump is storage-only** *(designed)* — capture is a single insert with zero side effects. Anything smarter (categorization, summaries, extraction) is deferred to a future LLM **batch-processing** flow that walks `isProcessed = false` entries when it gets designed. The flag ships in V1 so that flow needs no migration later.

### Connecting a client

What the user sees when a client such as Claude connects, and which calls are refused: `design/specs/auth.md`. This section says how the connection works underneath.

- **Supabase Auth is the authorization server**: it registers the client, holds the request and issues the token. The app hosts the consent page for it, and checks the token as the resource server behind `/api/mcp`.
- **Signing in to the app is a separate OAuth flow**, with Google. The consent page needs it first, so a signed-out user goes through the sign-in page and comes back.
- **What Supabase decides**:
  - A request expires 10 minutes after it starts, and belongs to the first account that opens it.
  - A token isn't bound to one resource: its `aud` is always `authenticated`. So any OAuth client the user allowed in this project can call the endpoint.
  - Once a grant, the user's permission for one client, is revoked, Supabase stops refreshing that client's tokens. A token already issued stays valid until it expires, 1 hour by default.
- **What the Supabase dashboard needs**: the OAuth Server enabled with `/oauth/consent` as its authorization path. Claude registers itself, so the dashboard needs dynamic client registration (DCR) too.
- **The app checks a token without calling Supabase each time**: it checks the signature against cached copies of the project's public keys (JWKS). It then checks the expiry, the issuer and the `client_id`. Only tokens of the OAuth server carry a `client_id`.

```mermaid
sequenceDiagram
    autonumber
    actor U as You (browser)
    participant C as Claude (MCP client)
    participant S as Supabase Auth
    participant A as Mars Workbench /oauth/consent
    participant M as Mars Workbench /api/mcp

    Note over C,M: First connect: discovery and client registration
    C->>M: call without a token
    M-->>C: 401, WWW-Authenticate points at /.well-known/oauth-protected-resource/api/mcp
    C->>M: read protected-resource metadata
    M-->>C: resource = /api/mcp, authorization server = Supabase Auth
    C->>S: read auth-server metadata, register (DCR)
    S-->>C: client_id

    C->>C: create PKCE verifier (kept) + challenge (sent)
    C->>U: open /auth/v1/oauth/authorize (client_id, redirect_uri, challenge, state)
    U->>S: GET authorize
    S->>S: check client + redirect_uri, create authorization_id (10 min)
    S-->>U: redirect to Site URL /oauth/consent?authorization_id
    U->>A: open consent page
    opt signed out
        A-->>U: sign-in page, Google sign-in, back to the consent page
    end
    A->>S: getAuthorizationDetails(id) with your session
    S->>S: bind the request to you (another account now gets not-found)
    alt already consented
        S-->>A: redirect_url with a code
        A-->>U: redirect straight to the client callback
    else consent needed
        S-->>A: client, scopes, redirect_uri, your email
        A-->>U: consent screen
        U->>A: Allow or Deny
        A->>S: approveAuthorization or denyAuthorization
        S-->>A: redirect_url (code and state, or error=access_denied)
        A-->>U: redirect to the client callback
    end
    U->>C: callback with code and state
    C->>S: POST /auth/v1/oauth/token (code + verifier)
    S-->>C: access token (JWT: sub = you, client_id = Claude) + refresh token

    Note over C,M: Every tool call
    C->>M: tool call with Authorization Bearer token
    M->>M: verify JWT (project JWKS, expiry, issuer, client_id), userId = sub
    M-->>C: tool result (invalid or expired token: 401)
    C->>S: refresh the token when it expires (the app is not involved)
```
