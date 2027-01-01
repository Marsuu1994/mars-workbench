# MCP (/api/mcp)

Planning with Claude over MCP, the protocol Claude uses to call an app's tools. The user talks to Claude, and Claude reads and changes the user's week, habits, projects and one-offs with the tools below.

Spec v2 (`.claude/rules/common/specs.md`): every item starts with an ID, and each test that checks it puts that ID in its title.

## Context

MCP has no screen of its own: what the user sees is the conversation in Claude, and then the pages of the app. Connecting Claude to the app, and checking who is calling: `design/specs/auth.md`.

- **Tools**: what Claude can call, one action each (Actions). Two of them only read, and the rest write.
- **Guide**: the text that tells Claude how to plan with the user.
- **Planning context**: what Claude reads about the user before it proposes anything.
- **Plans**: *this week's plan* is the one the user is working through. *Last week's plan* is one whose week has ended while no newer plan exists yet. The plan pages: `design/specs/plan.md`.
  - A plan's *mode* says which days daily habits run: Normal on weekdays only, Extreme on every day.
- **Habits**: work that repeats. A plan runs a habit daily or weekly, and has a *habit task* for each time it runs. The board: `design/specs/board.md`.
- **Projects**: a goal with an ordered path of steps. The Projects page: `design/specs/projects.md`.
- **One-offs**: single tasks on the priority matrix, in one of its four quadrants. The matrix: `design/specs/priorities.md`.
- **Dump**: the user's plain-text notes. The dump page: `design/specs/dump.md`.

## States

A plan whose week has ended is closed before Claude reads or writes anything that depends on it (`design/specs/shared.md`). The planning context (A2) then holds one of three things:

- **ST-1 No plan** — The user has no plan for this week and none waiting from last week. The context holds neither.
- **ST-2 Last week's plan waits** — Last week's plan has ended, and this week has no plan yet. The context holds last week's plan, so Claude can recap it, and no plan for this week.
- **ST-3 Active plan** — This week has a plan. The context holds that plan, and no longer last week's.

## Planning context

- **CTX-1** The planning context holds, beside the plan its state calls for (ST-1, ST-2, ST-3):
  - **CTX-1-1** the date: today, its weekday, the time zone, and the first and last day of the week
  - **CTX-1-2** the user's habits, whether or not a plan runs them, newest first: each one's title, description, size and points
  - **CTX-1-3** the projects that aren't archived, newest first: each one's title, goal, how many of its steps are done, and every step in path order
  - **CTX-1-4** the archived projects, newest first: each one's title, goal and how many of its steps are done, without the steps themselves
  - **CTX-1-5** the unfinished one-offs, in the matrix's order: each one's title, description, size, points, quadrant and the day it was created
- **CTX-2** A plan in the context shows:
  - **CTX-2-1** its description and its mode
  - **CTX-2-2** the habits the plan runs, in no set order: each one's title, whether the habit runs daily or weekly, and how often. Each also shows how many of its tasks are done, have expired, and were made in all.
  - **CTX-2-3** its one-offs, oldest first, the done ones included, each with its status on the board
  - **CTX-2-4** its project steps, the done ones included, each with its status on the board. They go by project, newest first, then in path order.
  - **CTX-2-5** the totals over all its habit tasks: how many are done, have expired, and were made in all
- **CTX-3** Every step of a project that isn't archived has a state:
  - **CTX-3-1** `UPCOMING`: on no week
  - **CTX-3-2** `THIS_WEEK`: unfinished, on this week's plan
  - **CTX-3-3** `LAST_WEEK`: unfinished, on last week's plan
  - **CTX-3-4** `DONE`: finished, with the day it was done
- **CTX-4** Every unfinished one-off has a state:
  - **CTX-4-1** `UNTRACKED`: on no week
  - **CTX-4-2** `THIS_WEEK`: on this week's plan
  - **CTX-4-3** `LAST_WEEK`: on last week's plan

## Actions

The user asks Claude in their own words, and Claude picks the tool.

| ID | Action | Where & how | Server action | Result |
| --- | --- | --- | --- | --- |
| A1 | Read the guide | Claude calls the tool at the start of a conversation | `get_planning_guide_before_everything` | Claude gets the guide |
| A2 | Read the planning context | Claude calls the tool before it proposes a change | `get_planning_context` | Claude gets the planning context (CTX-1) |
| A3 | Create this week's plan | ask Claude to plan the week, when this week has no plan | `create_plan` | this week has a plan (NEW-1 to NEW-6) |
| A4 | Change this week's plan | ask Claude to change the week | `update_plan` | the plan changes (PLAN-1 to PLAN-5) |
| A5 | Change a habit | ask Claude to change a habit itself | `update_habit` | the habit has its new title, description or size (HAB-1) |
| A6 | Create a project | ask Claude to start a project | `create_project` | the project exists with its whole path (PROJ-1) |
| A7 | Change a project | ask Claude to change a project or its steps, or to mark steps done | `update_project` | the project changes (PROJ-2) |
| A8 | Add one-offs | ask Claude to note down one or more tasks | `create_one_off_tasks` | the tasks are on the matrix (ONE-2) |
| A9 | Change one-offs | ask Claude to mark one-offs done, or move them to another quadrant | `update_one_off_tasks` | the one-offs are done or moved (ONE-3, ONE-4) |
| A10 | Save a dump entry | tell Claude to put something in the dump | `create_dump_entry` | the entry is in the dump, as the dump page saves one (`design/specs/dump.md`) |

- **RES-1** Every write returns what it wrote as it now stands, so Claude can tell the user:
  - **RES-1-1** the plan, after A3 and A4
  - **RES-1-2** the habit, after A5
  - **RES-1-3** the project with its whole path, after A6 and A7
  - **RES-1-4** the one-offs it added, finished or moved, in the order the call named them, after A8 and A9
  - **RES-1-5** the entry, after A10
- **RES-2** Two writes also say what they changed. A new description, mode, title or goal shows only in the plan or the project they return.
  - **RES-2-1** changing a plan (A4): the habits, one-offs and steps it added, changed or took off, each by its title
  - **RES-2-2** changing a project (A7): the steps it added, edited, moved, removed or marked done, each by its title, and whether it archived or unarchived the project

### Creating a plan

What A3 does beyond the plan page's own rules for a new plan (`design/specs/plan.md`):

- **NEW-1** The new plan runs the habits the call names, each daily or weekly and as often as the call says. A brand-new habit in the call joins the user's habits too.
- **NEW-2** The plan runs in Normal mode unless the call says Extreme. It has a description only when the call gives one.
- **NEW-3** What happens to last week's unfinished one-offs, and separately to its unfinished project steps:
  - **NEW-3-1** when the call doesn't say which one-offs, or which steps, move to the new plan, all of that kind do
  - **NEW-3-2** when the call says which, only those move, and none when it picks none. The other one-offs go back to the matrix, and the other steps to their project.
- **NEW-4** A one-off the call adds from the matrix goes straight into Todo.
- **NEW-5** An upcoming step the call adds waits in the backlog.
- **NEW-6** Last week's plan is completed, so the planning context no longer holds it (ST-3).

### Changing a plan

What A4 does:

- **PLAN-1** Only what the call names changes. The rest of the plan stays as it is.
- **PLAN-2** The call can change the plan's description or its mode alone. An empty description clears it.
- **PLAN-3** What the call can do with the plan's habits. Which habit tasks go and which are made again is the plan page's rule (`design/specs/plan.md`).
  - **PLAN-3-1** add one of the user's habits
  - **PLAN-3-2** add a brand-new habit, which joins the user's habits too
  - **PLAN-3-3** change how often a habit runs, or whether it runs daily or weekly
  - **PLAN-3-4** take a habit off the plan
- **PLAN-4** A one-off the call adds goes from the matrix straight into Todo. One it takes off goes back to the matrix.
- **PLAN-5** An upcoming step the call adds waits in the backlog. One it takes off goes back to its project, in the same place on the path.

### Habits

- **HAB-1** Changing a habit (A5) changes the title, description or size the call gives, and leaves the others.
- **HAB-2** Habit tasks already made keep their old title and size. Tasks made from then on have the new ones.

### Projects

- **PROJ-1** A new project (A6) has the steps the call gives, in that order, every one `UPCOMING`. It can have none.
- **PROJ-2** One call (A7) can change several things at once:
  - **PROJ-2-1** the project's title
  - **PROJ-2-2** its goal; an empty goal clears it
  - **PROJ-2-3** its steps: add, edit, move and remove them, and mark them done
  - **PROJ-2-4** whether it is archived
- **PROJ-3** A step the call adds or moves goes right before the step the call names, or to the end of the path when it names none.
- **PROJ-4** Removing a step deletes it, and the steps after it move up one. A step on this week's plan leaves the board too.
- **PROJ-5** Which week a step marked done counts for:
  - **PROJ-5-1** a step on no week joins this week's plan
  - **PROJ-5-2** a step on no week stays on none when this week has no plan
  - **PROJ-5-3** a step on this week's plan stays there
  - **PROJ-5-4** a step on last week's plan stays there
- **PROJ-6** Archiving a project takes its unfinished steps off their week. Steps the same call marks done keep their week.
- **PROJ-7** Unarchiving brings the project back with its path. Its unfinished steps stay off the week.

### One-offs

- **ONE-1** Each new one-off (A8) has a title, a size, a quadrant and, when the call gives one, a description.
- **ONE-2** New one-offs go on the matrix in the quadrant the call gives each, on no week. Within a quadrant they keep the call's order.
- **ONE-3** Which week a one-off marked done (A9) counts for:
  - **ONE-3-1** a one-off on no week joins this week's plan
  - **ONE-3-2** a one-off on no week stays on none when this week has no plan
  - **ONE-3-3** a one-off on this week's plan stays there
  - **ONE-3-4** a one-off on last week's plan stays there
- **ONE-4** Moving a one-off to another quadrant (A9) changes only its quadrant: one on this week's plan stays there, with its status.

## Rules

Every rule holds on the server, except R1 and R20, which only Claude can keep.

### Every call

- **R1** Claude writes only after the user approves the list of changes. The guide and every tool that writes tell Claude so. The server doesn't hold this limit, since it can't see the conversation.
- **R2** A refused call changes nothing, even when only one part of it is wrong.
- **R3** A refused call tells Claude why, and names what was wrong.
- **R4** When something unexpected fails, Claude gets a general message with no technical detail, and the error is logged.
- **R5** A call reads and changes only the data of the user who connected Claude. A call that names anyone else's plan, habit, project, step or one-off is refused.
- **R6** Planning comes before scheduling:
  - **R6-1** creating or changing a project (A6, A7) never puts an unfinished step on a week
  - **R6-2** creating or changing a plan (A3, A4) never creates a project

### Plans

- **R7** A3 is refused while this week has a plan. Left open on purpose: two creates at the same moment can both go through.
- **R8** A3 is refused when the plan would be empty, with no habit, one-off or step.
- **R9** A4 changes only this week's plan. A plan Claude read before its week ended is refused.
- **R10** A call that changes the plan's habits is refused when it names a habit:
  - **R10-1** to add to this week's plan (A4), and the plan already runs it
  - **R10-2** to run differently or take off (A4), and the plan doesn't run it
  - **R10-3** twice, when creating a plan (A3) or changing it (A4)
- **R11** Only some one-offs can be named in A3 and A4:
  - **R11-1** to add: an `UNTRACKED` one. One left on last week's plan moves only by carrying it over (NEW-3).
  - **R11-2** to carry over: an unfinished one on last week's plan
  - **R11-3** to take off: an unfinished one on this week's plan
- **R12** Only some steps can be named in A3 and A4:
  - **R12-1** to add: an `UPCOMING` one of a project that isn't archived. One left on last week's plan moves only by carrying it over (NEW-3).
  - **R12-2** to carry over: an unfinished one on last week's plan
  - **R12-3** to take off: an unfinished one on this week's plan
- **R13** A one-off to add, or a step to add, carry over or take off, can be named only once in a call.

### Projects

- **R14** A project holds at most 50 steps, when Claude creates it and after every change.
- **R15** A done step is locked: it can't be edited, moved, removed or marked done again, and no step can be placed right before it. So marking a step done is final.
- **R16** When a call names the step to place another one before (PROJ-3), that must be a different step, and one that stays on the same project's path.
- **R17** An archived project changes only when the same call unarchives it.

### One-offs

- **R18** A8 adds 1 to 20 one-offs in one call.
- **R19** A9 takes only unfinished one-offs, each named once in the whole call. So marking a one-off done is final.

### The dump

- **R20** Claude saves a dump entry (A10) only when the user clearly says to put something in the dump. It first shows the user the exact text, which is a transcript when the user spoke. The guide and the tool tell Claude so, as in R1.

## Journeys

- **J1 Planning a first week**, with no plan yet:
  - **J1-1** read the guide (A1), then the planning context (A2): it holds no plan (ST-1)
  - **J1-2** create a project with one step (A6)
  - **J1-3** create the week's plan with a new daily habit and that step (A3): this week has a plan
  - **J1-4** give the plan a description (A4)
  - **J1-5** rename the habit (A5), then the project (A7)
  - **J1-6** read the planning context (A2): it holds the plan with its description, and the project with its new title
- **J2 Planning the next week**, with last week's plan ended, and a one-off and a project step left unfinished on it:
  - **J2-1** read the guide (A1), then the planning context (A2): it holds last week's plan and no plan for this week (ST-2)
  - **J2-2** create this week's plan with one of the user's habits (A3): the one-off and the step move to it (NEW-3)
  - **J2-3** read the planning context (A2): it holds this week's plan, and no longer last week's (ST-3)
- **J3 Keeping one-offs**, with a plan for this week:
  - **J3-1** read the guide (A1), then the planning context (A2): it holds no one-offs
  - **J3-2** add two one-offs (A8)
  - **J3-3** mark one of them done (A9)
  - **J3-4** read the planning context (A2): the finished one is on the plan as done, and the other is still `UNTRACKED`
