# Projects (/kanban/projects)

Spec v2 (`.claude/rules/common/specs.md`): every item starts with an ID, and each test that checks it puts that ID in its title.

## Context

A *project* is a goal the user reaches through an ordered list of *steps*, its *path*. A step never expires. It waits in its project until the user puts it on a week, then moves across the board like any other task (`design/specs/board.md`).

- **Header**: the page's title and, on desktop, its New project button.
- **List**: a card for each *active* project, which is one that isn't archived.
  - **Archived**: a section under the cards, for the projects the user has put away.
- **Detail**: the *selected* project. Desktop shows it beside the list, and mobile in the list's place.
  - **Path**: a row for each of the project's steps.
- **Project modal**: the form that creates a project, or edits or archives one.
- **Step modal**: the form that adds a step, or edits or deletes one.

Where a step stands has four names:

- *Done*: the user finished it.
- *This week*: it is unfinished and on this week's plan, in the board's backlog or in Todo.
- *Last week*: it is unfinished and still on the plan of a week that has ended, until the user makes the next plan (`design/specs/plan.md`).
- *Upcoming*: it is unfinished and on no plan.

Claude can also create and change projects, over MCP (`design/specs/mcp.md`).

## States

Opening the page runs the sync first (`design/specs/shared.md`). The server then sends every project with its steps, the archived ones included, and this week's plan when there is one.

- **ST-1 No projects** — The user has no project, not even an archived one. In place of the list and the detail, the page says there are no projects yet, and what a project is. Under that are a **New project** button (A1) and a line saying Claude can draft a project.
- **ST-2 Projects** — The user has at least one active project:
  - **ST-2-1** desktop: the list, with the selected project's detail beside it (SEL-2)
  - **ST-2-2** mobile: the list alone, or the detail alone once the user picks a project (SEL-2)
- **ST-3 Every project archived** — The list holds only the Archived section, which starts open (ARC-2):
  - **ST-3-1** desktop: the detail's place says no project is active, with a **New project** button (A1)
  - **ST-3-2** mobile: only the list shows, with its **New project** button (LIST-4)
- **ST-4 No plan this week** — The server sends no plan. A warning above the selected project says this week has no plan yet, with a **Create plan** link (A19). Every upcoming step's **+ This week** is disabled.

## Header

- **HD-1** The header shows the page's title, **Projects**. Where **New project** (A1) is:
  - **HD-1-1** desktop: at the header's right end, once the user has a project
  - **HD-1-2** mobile: not in the header; the list holds it (LIST-4)

## List

- **LIST-1** The list shows every active project, the newest first.
- **LIST-2** What a project's card shows:
  - **LIST-2-1** desktop: its title, its progress as done steps out of all steps (**2/5**), and a bar filled to that share. Under them are its next step and, when any of its steps are on this week, **N this week**, counting those unfinished steps.
  - **LIST-2-2** mobile: its title, the same progress, its next step, and a chevron
- **LIST-3** A card's next step is the first unfinished one in the path, after the word **Next:**. A project with no unfinished step shows one of these instead:
  - **LIST-3-1** every step is done: **All steps done**
  - **LIST-3-2** it has no steps: **No steps yet**
- **LIST-4** On mobile, a full-width **New project** button (A1) sits under the active projects, above the Archived section.

### Archived

- **ARC-1** The Archived section shows only when a project is archived. Its header reads **Archived**, with how many there are, and opens or closes the section (A10).
- **ARC-2** Each time the page loads, the section starts closed, or open when no project is active. The page doesn't remember how the user left it. Archiving the last active project doesn't open a section that is already on the page.
- **ARC-3** Open, the section has a row for each archived project, the newest first: its title, its done steps out of all steps, and **Unarchive** (A9). The row opens nothing: an archived project's detail never shows.

## Detail

### Which project is selected

- **SEL-1** The page's address names the selected project. So a reload keeps the project selected, and the browser's Back goes to the one selected before.
- **SEL-2** When the address names no project, an archived one or one that doesn't exist:
  - **SEL-2-1** desktop: the newest active project is selected
  - **SEL-2-2** mobile: the list shows
- **SEL-3** Picking a project (A3) shows its detail at once, without waiting for the server.
- **SEL-4** On desktop, the selected project's card is framed in the list, whether the user picked it or not.

### The project

- **DET-1** The detail opens with the project's title, its goal when it has one, and **Edit** (A5). Under them, a bar and a count show its progress, **2 of 5 steps**.
- **DET-2** On mobile, **All projects** sits above the title and goes back to the list (A4).
- **DET-3** When a project has steps and every one is done, a notice above the path says so. It says the user can add the next steps below (DET-5), and has one button, **Archive** (A8). The notice goes once the project has an unfinished step.
- **DET-4** A project with no steps shows a box in place of its path, with **Add the first step** (A11).
- **DET-5** Once a project has a step, **Add step** (A11) sits under its path.

### Path

- **PATH-1** The path lists the done steps first, in the order they were finished. Done steps finished at the same moment go by step number. The unfinished steps follow, by step number.
- **PATH-2** Every row shows the step's number and title. Whether it shows the step's description too:
  - **PATH-2-1** desktop: an unfinished step's row does, and a done step's doesn't
  - **PATH-2-2** mobile: no row does
- **PATH-3** A done step's row is dimmed and shows a ✓ with the day it was finished. It has no button.
- **PATH-4** An unfinished step's row says where the step stands:
  - **PATH-4-1** this week: the row is tinted. It reads **This week · backlog** or **This week · todo**, by where the step is on the board; on mobile, **backlog** or **todo**.
  - **PATH-4-2** last week: it reads **Last week · backlog** or **Last week · todo**; on mobile, **Last week**
  - **PATH-4-3** upcoming: it shows **+ This week** (A17), which mobile shortens to **+ Week**. Desktop also shows the step's size and points.
- **PATH-5** Every unfinished step's row has an edit button (A13). A step that is on this week and still in the backlog also has a **×** (A18).

## Project modal

- **PM-1** **New Project** holds a line on what a project is, a title and an optional goal. Its button reads **Create project** (A2).
- **PM-2** **Edit Project** holds the title and the goal, filled in with the project's own, **Save changes** (A6) and **Archive** (A7).
- **PM-3** Pressing **Archive** in the modal archives nothing yet. The modal's buttons give way to a question that says the project's unfinished steps will leave this week, with two answers:
  - **PM-3-1** **Archive** archives the project
  - **PM-3-2** **Keep** brings the modal's buttons back

## Step modal

- **SM-1** **Add Step** holds a title, an optional description and a size, which starts at S. Under the modal's title are the project's title and the number the step will have. Its button reads **Add step** (A12).
- **SM-2** **Edit Step** holds the same fields, filled in with the step's own, and the step's number under the modal's title. It has **Save changes** (A14) and **Delete step** (A15).
- **SM-3** The first press on **Delete step** deletes nothing: the button turns into **Delete step?**. Pressing it again deletes the step.
- **SM-4** Under the sizes, the modal says how many hours of effort the picked one stands for. For L and XL it also suggests splitting the step.

## Both modals

- **MOD-1** Where a modal opens:
  - **MOD-1-1** desktop: in the middle of the window
  - **MOD-1-2** mobile: as a sheet from the bottom
- **MOD-2** A modal closes, saving nothing, with its close button, **Cancel** or Esc (A20). A press outside it doesn't close it, so a stray press never loses what the user typed.
- **MOD-3** The button that saves is disabled while the title is empty or only spaces.
- **MOD-4** After a save, an archive or a delete, the modal stays open until the page holds the new data. Then it closes onto the updated page.
- **MOD-5** When the server refuses a change or can't be reached, the modal stays open with what the user typed. It says what went wrong, and the user can try again.

## Actions

| ID | Action | Where & how | Server action | Result |
| --- | --- | --- | --- | --- |
| A1 | Open New Project | click **New project** in the header, the list or an empty state | — | **New Project** opens (PM-1) |
| A2 | Create a project | click **Create project** in the project modal | `createProjectAction` | the project is at the top of the list and selected, with no steps (DET-4); mobile opens its detail |
| A3 | Pick a project | click its card in the list | — | its detail shows (SEL-3) |
| A4 | Go back to the list | on mobile, click **All projects** in the detail | — | the list shows in the detail's place |
| A5 | Open Edit Project | click **Edit** in the detail | — | **Edit Project** opens (PM-2) |
| A6 | Save a project | click **Save changes** in the project modal | `updateProjectAction` | the list and the detail show the new title and goal; an emptied goal is gone |
| A7 | Archive from the modal | click **Archive** in the project modal, then again to confirm (PM-3) | `archiveProjectAction` | the project moves to Archived (CH-3) |
| A8 | Archive from the notice | click **Archive** in the detail's notice (DET-3), once, with no question | `archiveProjectAction` | the project moves to Archived (CH-3) |
| A9 | Unarchive | click **Unarchive** on an archived project's row | `unarchiveProjectAction` | the project is back in the list and selected; mobile opens its detail |
| A10 | Open or close Archived | click the Archived section's header | — | its rows show, or are hidden again |
| A11 | Open Add Step | click **Add step** or **Add the first step** in the detail | — | **Add Step** opens (SM-1) |
| A12 | Add a step | click **Add step** in the step modal | `addProjectStepAction` | the step is at the end of the path, upcoming |
| A13 | Open Edit Step | click the edit button on an unfinished step's row | — | **Edit Step** opens (SM-2) |
| A14 | Save a step | click **Save changes** in the step modal | `updateProjectStepAction` | the step's row shows its new fields, and so does its board card when it is on this week |
| A15 | Delete a step | click **Delete step** in the step modal, then again to confirm (SM-3) | `deleteProjectStepAction` | the step is gone, from the board too, and the steps after it move up one number (R4) |
| A16 | Reorder steps | drag an unfinished step's row to another place among the unfinished steps; with a finger, hold the row first | `moveProjectStepAction` | the step stays where it was dropped, and the path is numbered anew (R4) |
| A17 | Put a step on this week | click **+ This week** on an upcoming step's row | `scheduleProjectStepAction` | the step is on this week, in the board's backlog |
| A18 | Take a step off this week | click **×** on the step's row | `unscheduleProjectStepAction` | the step is upcoming again, at the same place in the path |
| A19 | Create a plan | click **Create plan** in the warning (ST-4) | — | the plan page opens |
| A20 | Close a modal | click its close button or **Cancel**, or press Esc | — | it closes, and nothing is saved (MOD-2) |

### When a change shows

- **CH-1** Reordering a step, putting one on this week and taking one off (A16, A17, A18) show at once, before the server answers. The project's card in the list follows.
- **CH-2** When the server refuses one of those changes, the step goes back to how it was.
- **CH-3** An archived project leaves the active projects, and the page's address no longer names it:
  - **CH-3-1** desktop: the newest active project is selected
  - **CH-3-2** mobile: the list shows
- **CH-4** **Archive** in the notice and **Unarchive** (A8, A9) stay disabled until the page holds the new data. When the server refuses, nothing moves and the button can be pressed again.

## Rules

- **R1** A project needs a title, and so does a step. The page holds this (MOD-3), and the server refuses a title that is empty or only spaces.
- **R2** A project holds at most 50 steps. The server refuses one more, and the step modal says why (MOD-5).
- **R3** A done step is locked: it can't be edited, deleted or moved, and no step can be placed right before it. The page offers none of these (PATH-3), and the server refuses them.
- **R4** The server numbers a project's steps from 1 with no gap, after every add, delete and reorder. Moving a step can change a done step's number, but never the order of the done steps.
- **R5** An archived project takes no change until it is unarchived: not to its title, its goal, its steps or their order. None of its steps can go on a week. The page offers none of these (ARC-3), and the server refuses them.
- **R6** Archiving a project takes its unfinished steps off the plan they are on, this week's or last week's, and off the board. They wait in the project again, upcoming, at the same place in the path. Its done steps stay on the plan they were finished on.
- **R7** Only the user archives a project: here (A7, A8), or by agreeing when Claude proposes it (`design/specs/mcp.md`). A project whose last step is finished stays active.
- **R8** Unarchiving a project brings it back with every step, in the same order.
- **R9** A project can't be deleted: the page offers only archiving, and the server has no way to delete one.
- **R10** An upcoming step can go on this week whatever its place in the path. The server refuses when this week has no plan, and when the step is already on a plan.
- **R11** Only a step still in this week's backlog can be taken off the week here. The page offers it on no other step (PATH-5), and the server refuses it. A step in Todo leaves the week through the plan (`design/specs/plan.md`), when its project is archived (R6) or when it is deleted (A15).
- **R12** The server only reads and changes the user's own projects and steps.

## Journeys

- **J1 A first project - desktop**, with no projects and a plan for this week:
  - **J1-1** the page says there are no projects yet (ST-1)
  - **J1-2** open New Project and create one (A1, A2): it is selected, with no steps
  - **J1-3** add a first step and then a second (A11, A12): the path shows them as 1 and 2
  - **J1-4** reload: the project is still selected, with both steps
- **J2 A first project - mobile**: J1 on a phone, with the same data and the same steps, except:
  - **J2-1** create a project (A2): its detail opens in the list's place
  - **J2-2** after the reload, go back to the list (A4): the project's card shows 0/2
- **J3 Work through a path - desktop**, with a plan for this week, a project of three steps and a newer project:
  - **J3-1** the page shows the newer project's detail beside the list (SEL-2)
  - **J3-2** pick the older project (A3): its path shows its three steps
  - **J3-3** put its first step on this week (A17): the row reads **This week · backlog**, and its card in the list **1 this week**
  - **J3-4** put its third step on this week, then take it off (A17, A18): it is upcoming again
  - **J3-5** drag its third step before the second (A16): the path reads first, third, second, numbered 1 to 3
  - **J3-6** edit the first step's title (A13, A14): the row shows the new title
  - **J3-7** delete the last step (A13, A15): two steps are left
  - **J3-8** open the board: its backlog holds the first step, under its new title, and no other step of the project
- **J4 Work through a path - mobile**: J3 on a phone, with the same data and the same steps, except:
  - **J4-1** the page shows the list alone, and picking the older project opens its detail in the list's place (A3)
  - **J4-2** put the first step on this week (A17): the row reads **backlog**
- **J5 Put projects away - desktop**, with a plan for this week, a project whose every step is done and a newer, unfinished project:
  - **J5-1** pick the finished project (A3): the notice says all its steps are done (DET-3)
  - **J5-2** archive it from the notice (A8): the newer project is selected, and the Archived section shows, closed, with 1
  - **J5-3** archive the newer project from its modal (A5, A7): no project is active (ST-3)
  - **J5-4** reload: the Archived section is open, with both projects
  - **J5-5** unarchive the finished project (A9): it is selected, and the Archived section holds 1
- **J6 Put projects away - mobile**: J5 on a phone, with the same data and the same steps, except:
  - **J6-1** after each archive (A8, A7), the list shows
  - **J6-2** pick the newer project (A3), then archive it from its modal (A5, A7)
  - **J6-3** unarchive the finished project (A9): its detail opens in the list's place
- **J7 A week with no plan - desktop**, with a project of one step and no plan for this week:
  - **J7-1** the warning shows above the project, and the step's **+ This week** is disabled (ST-4)
  - **J7-2** press **Create plan** (A19): the plan page opens
- **J8 A week with no plan - mobile**: J7 on a phone, with the same data and the same steps, except that the user picks the project first (A3).
