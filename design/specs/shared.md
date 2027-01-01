# Shared: the sync

Spec v2 (`.claude/rules/common/specs.md`): every item starts with an ID, and each test that checks it puts that ID in its title.

## Context

The sync brings this week's plan up to date with the calendar. It has no screen and no button: it runs by itself (`› When it runs`), and the pages show what it changed.

- **When it runs**: what sets the sync off.
- **A new day**: what the sync changes on the first visit of a day.
- **The week's end**: what the sync changes on the first visit after the plan's week is over.

The pages that show the result each have a spec: the board (`design/specs/board.md`), the priority matrix (`design/specs/priorities.md`), the plan pages (`design/specs/plan.md`) and Projects (`design/specs/projects.md`). Claude's tools are in `design/specs/mcp.md`.

Terms:

- **Habit task**: one of the tasks a habit has on the plan. A *daily* habit's tasks each belong to one day, and a *weekly* habit's to the whole week.
- **Expired**: a habit task whose time passed before it was done. What the board shows of one: `design/specs/board.md › COL-6` and `design/specs/board.md › CARD-10`.

## States

What the sync finds on a visit, and what it gives the page:

- **ST-1 No plan this week** — The user has no plan for this week (`ACTIVE`). The sync changes nothing and gives the page no plan, so the page shows its own no-plan screen, which its spec describes. On the board that is the empty board (`design/specs/board.md › ST-1`, `design/specs/board.md › ST-2`).
- **ST-2 First visit of the day** — There is a plan for this week, and the sync hasn't run today. The sync makes a new day's changes (`› A new day`) and gives the page the plan.
- **ST-3 Already up to date** — There is a plan for this week, and the sync has run today or the plan was made today. The sync changes nothing and gives the page the plan.
- **ST-4 The week is over** — The plan is from a week that has ended. The sync closes that week (`› The week's end`) and gives the page no plan, as in ST-1.

## When it runs

- **RUN-1** The sync runs before anything reads this week's plan, so the result is the same whichever page the user opens first. It runs before:
  - **RUN-1-1** the board, the priority matrix, the Projects page or a plan page shows
  - **RUN-1-2** the sidebar and the dock show, so their **Plan** link never opens a plan whose week is over
  - **RUN-1-3** the matrix tracks a one-off for this week or finishes one
  - **RUN-1-4** the Projects page puts a step on this week or takes one back
  - **RUN-1-5** a plan page saves a new plan or a change to this week's
  - **RUN-1-6** Claude reads the planning context, makes or changes a plan, or changes a project or one-offs the user already has

## A new day

- **DAILY-1** A daily habit's tasks from earlier days that aren't done expire, whether they were in the backlog or in Todo. They expire on a weekend too. The done ones stay done.
- **DAILY-2** Each daily habit gets today's tasks, as many as it runs a day, and they wait in the backlog.
- **DAILY-5** A day on which the sync never ran gets no tasks: missed days aren't filled in later.
- **DAILY-3** On a Saturday or a Sunday, the plan's mode decides whether daily habits get tasks:
  - **DAILY-3-1** Normal: they get none
  - **DAILY-3-2** Extreme: they get them as on any other day
- **DAILY-4** Weekly habit tasks, project steps and one-offs stay as they are.

## The week's end

- **WEEK-1** The ended plan is no longer this week's. It waits for the user to make the next plan (`PENDING_UPDATE`).
- **WEEK-2** Every habit task on it that isn't done expires, daily and weekly. The done ones stay done.
- **WEEK-3** One-offs and project steps never expire. The unfinished ones stay on the ended plan, in the backlog or Todo as they were, until the next plan carries them over or lets them go (`design/specs/plan.md`).

## Rules

- **R1** A day starts at midnight in Los Angeles (`KANBAN_TZ`), wherever the user or the server is, and a week starts on Monday. So late on Sunday evening there, the week isn't over yet.
- **R2** When two pages open at the same moment on a new day, the server still gives each daily habit today's tasks only once.
