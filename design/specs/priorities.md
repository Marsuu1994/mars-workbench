# Priorities (/kanban/priorities)

Spec v2 (`.claude/rules/common/specs.md`): every item starts with an ID, and each test that checks it puts that ID in its title.

## Context

The Priorities page holds the user's one-offs: single tasks that belong to no habit and no project. The user sorts them by urgency and importance, puts the ones they will do this week on the board, and marks done the ones they have finished.

- **Title bar**: the page's name and how many one-offs there are. On a phone it also holds the **+** button.
- **Hint bar**: one line under the title bar, which says how to use the page or that there is no plan for this week.
- **Matrix**: the four quadrants, each a list of cards: Do First, Schedule, Squeeze In and Maybe Later.
- **Cards**: one card for each one-off.
  - A *tracked* one-off is on this week's plan, so it is on the board too (`design/specs/board.md`).
- **Move to**: the choices a card opens, in a popover on desktop and in a sheet on a phone.
- **Add form**: where the user writes a new one-off.
- **Toasts**: the short messages at the bottom of the screen after a one-off is marked done or added.

Claude reads and changes the same one-offs over MCP (`design/specs/mcp.md`).

## States

Opening the page runs the sync first (`design/specs/shared.md`), so a plan whose week has ended no longer counts as this week's. In both states the server sends every one-off that isn't done.

- **ST-1 Active plan**: there is a plan for this week (`ACTIVE`), and the server sends which one it is. The hint bar says how to use the page (HINT-1), and a one-off can be tracked (MOVE-2).
- **ST-2 No active plan**: there is no plan for this week, because the user has never made one or because last week's has ended. The server sends no plan. The hint bar says so (HINT-2), and no one-off can be tracked (MOVE-4).

## Title bar

- **BAR-1** The title bar shows the page's name, **My Priorities**, and two counts: every one-off on the matrix, and the tracked ones among them:
  - **BAR-1-1** desktop: **5 total · 2 tracking this week**, and under the name a line that says one-offs aren't tied to the weekly plan
  - **BAR-1-2** mobile: **5 total · 2 this week**, and a round **+** button after it (A7)

## Hint bar

- **HINT-1** With an active plan, the hint bar goes by width:
  - **HINT-1-1** desktop: it says to drag a card between quadrants to reprioritize it, and to click its **→** to move it
  - **HINT-1-2** mobile: there is no hint bar
- **HINT-2** With no active plan, the hint bar shows on both widths. It warns that there is no active plan, links to **Create Plan** (A9), and says that tasks can still be marked done.

## Matrix

- **MX-1** The matrix shows every one-off of the user's that isn't done: the ones on no week, the tracked ones, and the ones still on last week's plan. A done one-off never shows.
- **MX-2** The quadrants stand two by two: Do First and Schedule on top, Squeeze In and Maybe Later under them. The left edge names the rows **Important** and **Not Important**, and the bottom edge names the columns **Urgent** and **Not Urgent**.
- **MX-3** Each quadrant's header shows its name and how many cards it holds:
  - **MX-3-1** desktop: the full name, and beside it what the quadrant means: **Urgent & Important**, **Important** or **Urgent**. Maybe Later has only its name.
  - **MX-3-2** mobile: a short name alone: **Do First**, **Schedule**, **Squeeze** or **Later**
- **MX-4** Within a quadrant, the cards go by when they were created, the oldest first. Ties go by id.
- **MX-5** Where a quadrant's **Add** button (A7) is:
  - **MX-5-1** desktop: under the quadrant's cards
  - **MX-5-2** mobile: nowhere. The title bar's **+** takes its place (BAR-1-2).
- **MX-6** While a card is dragged over a quadrant, that quadrant says what dropping it there marks it as, such as **Drop here — mark Urgent & Important**. The other quadrants say nothing.

## Cards

- **CARD-1** A card shows the one-off's title and its size:
  - **CARD-1-1** desktop: the description too, on one line, and the points beside the size. Pointing at the card with the mouse shows its **→** button (A2).
  - **CARD-1-2** mobile: neither the description nor the points, and no **→**: the whole card is pressed instead (A2)
- **CARD-2** A tracked card shows the same as any other (CARD-1), except that it is dimmed and a tag takes the place of its size:
  - **CARD-2-1** desktop: **This Week**, in place of the size and the points
  - **CARD-2-2** mobile: **★**, in place of the size
- **CARD-3** A one-off still on last week's plan has the same card as one on no week.

## Move to

- **MOVE-1** Where the choices open:
  - **MOVE-1-1** desktop: in a popover beside the card, fully on screen. It opens below the card, or above it when there is no room below.
  - **MOVE-1-2** mobile: in a sheet from the bottom, under the one-off's title, description, size and points
- **MOVE-2** With an active plan, a card that isn't tracked offers **Todo** (A4), and then **Done** (A5).
- **MOVE-3** A tracked card offers **Done** alone.
- **MOVE-4** With no active plan, the choices still open on both widths. **Todo** is there but can't be pressed, under a note that reads **No active plan yet**. **Done** can be pressed.

## Add form

- **ADD-1** Where the form opens:
  - **ADD-1-1** desktop: in the middle of the screen
  - **ADD-1-2** mobile: in a sheet from the bottom
- **ADD-2** The form asks for a title, a description and a size. The title is required and the description isn't. The size starts at **XS**.
- **ADD-3** At its top, the form says that one-offs don't repeat and never expire. Each size shows its points, and under the sizes the form says about how many hours the picked one takes. For **L** and **XL** it also suggests splitting the task.
- **ADD-4** Which quadrant the new one-off goes in:
  - **ADD-4-1** desktop: the quadrant whose **Add** was pressed. The form doesn't ask for it.
  - **ADD-4-2** mobile: the one picked in the form, which shows the four quadrants two by two, as the matrix does. Schedule is picked at first.
- **ADD-5** After **Add to matrix** is pressed, the form stays open until the new card is on the matrix, and then closes.
- **ADD-6** If the one-off can't be saved, the form stays open with what the user wrote, and shows an error.

## Toasts

- **TOAST-1** Marking a one-off done shows a toast that reads **Marked done**, with an **Undo** button (A6) and a bar that drains over 5 seconds (`fx-countdown`). When the bar is empty the toast goes, and the one-off stays done. The toast sits:
  - **TOAST-1-1** desktop: at the bottom of the screen, in the middle
  - **TOAST-1-2** mobile: above the tab bar
- **TOAST-2** Whether the toast says how many points the one-off adds to the week:
  - **TOAST-2-1** with an active plan: it does, as in **Marked done · +3 pts this week**
  - **TOAST-2-2** with no active plan: it reads **Marked done** alone
- **TOAST-3** The bar stops draining while the mouse is over the toast, and goes on once the mouse leaves it.
- **TOAST-4** Marking a second one-off done replaces the first one's toast and starts the 5 seconds again. The first one-off can't be undone any more.
- **TOAST-5** Once the add form has closed on a new one-off (ADD-5):
  - **TOAST-5-1** desktop: no toast shows, since the new card appears in the quadrant the user pressed
  - **TOAST-5-2** mobile: a toast reads **Added to** and the quadrant's name, and goes after 2.5 seconds

## Actions

| ID | Action | Where & how | Server action | Result |
| --- | --- | --- | --- | --- |
| A1 | Reprioritize | drag a card onto another quadrant, on either width | `updateTaskQuadrantAction` | the card moves to that quadrant (MV-1) |
| A2 | Open Move to | desktop: press the **→** of the card under the mouse; mobile: press the card | — | the choices open (MOVE-1) |
| A3 | Close Move to | press anywhere outside it, or on desktop press the **→** again | — | the choices close and nothing changes |
| A4 | Track this week | press **Todo** in Move to | `trackTaskAction` → `TODO` | the choices close, and the one-off is tracked (MV-2) |
| A5 | Mark done | press **Done** in Move to, with or without an active plan, tracked or not | `completeTaskAction` | the choices close, the one-off is done (MV-3), and its toast shows (TOAST-1). Nothing asks the user to confirm. |
| A6 | Undo | press **Undo** in the toast | `undoCompleteTaskAction` | the toast goes, and the one-off is back (MV-4) |
| A7 | Add a one-off | press **Add** in a quadrant (desktop) or **+** in the title bar (mobile), fill in the form, and press **Add to matrix** | `createAdhocTaskAction` | the new one-off is on the matrix (MV-5) |
| A8 | Close the add form | press **Cancel** or the form's close button. A press outside the form doesn't close it. | — | the form closes, and nothing is added |
| A9 | Start a plan | press **Create Plan** in the hint bar | — | the plan page opens |

### What each action changes

- **MV-1** Reprioritizing (A1) changes the quadrant and nothing else, so a tracked one-off stays on the week. The card takes its place by when it was created (MX-4), not where it was dropped. A card dropped back in its own quadrant changes nothing.
- **MV-2** Tracking (A4) puts the one-off on this week's plan, in the board's Todo. Its card stays in its quadrant and becomes a tracked card (CARD-2).
- **MV-3** Marking done (A5) takes the card off the matrix and records when the one-off was finished. Which week its points count for:
  - **MV-3-1** on no week, with an active plan: this week. The one-off joins this week's plan, in the board's Done.
  - **MV-3-2** on no week, with no active plan: none. It stays on no week.
  - **MV-3-3** tracked: this week, as when it is finished on the board
  - **MV-3-4** still on last week's plan: last week. It stays on that plan.
- **MV-4** Undoing (A6) puts the card back where it was, as it was before, tracked or not, and clears the time it was finished. The one-off leaves this week's plan only if marking it done had put it there (MV-3-1). An **Undo** pressed while the one-off is still being saved as done waits for that save.
- **MV-5** Adding (A7) puts the one-off in its quadrant (ADD-4), on no week.
- **MV-6** For A1, A4, A5 and A6, the card and the counts (BAR-1, MX-3) change before the server answers.
- **MV-7** If the server refuses one of those four, the card and the counts go back to what they were. When it refuses to mark a one-off done (A5), the toast goes too.
- **MV-8** Once a change is saved, the matrix reloads its data. After A4, A5 and A6 the board reloads its data too.

## Rules

- **R1** The server tracks a one-off only when there is a plan for this week. It refuses when that plan's week has ended since the page was opened. On the page, **Todo** can't be pressed without a plan (MOVE-4).
- **R2** The server tracks only a one-off that is on no week. On the page, a tracked card doesn't offer it (MOVE-3).
- **R3** The server changes only the user's own one-offs.
- **R4** The server reprioritizes, tracks and marks done only one-offs that aren't done yet.
- **R5** The server refuses a new one-off with no title, which the form requires too (ADD-2).
- **R6** The page can't take a tracked one-off off the week. The user does that by editing the plan (`design/specs/plan.md`).
- **R7** **Undo** is the only way to bring a done one-off back: the board can't move it out of Done (`design/specs/board.md › R1`).
- **R8** The server lets an undo take a one-off off a week, never put one on a week.

## Journeys

- **J1 Sort out the week's one-offs - desktop**, with a plan for this week and two one-offs on no week, one in Do First and one in Schedule:
  - **J1-1** the page (ST-1): each card is in its quadrant, and the title bar reads **2 total · 0 tracking this week**
  - **J1-2** add a one-off from Squeeze In's **Add** (A7): the form closes, and the new card is in Squeeze In
  - **J1-3** drag the new card onto Schedule (A1): it is under the card that was there
  - **J1-4** track Schedule's first one-off (A2, A4): its card shows **This Week**, and the title bar reads **3 total · 1 tracking this week**
  - **J1-5** mark Do First's one-off done (A2, A5): its card is gone, and the toast says what it adds to the week
  - **J1-6** undo it (A6): its card is back in Do First
  - **J1-7** mark it done again (A2, A5)
  - **J1-8** reload: Schedule holds the tracked card and then the new one, and the done one-off isn't on the matrix
  - **J1-9** open the board: the tracked one-off is in Todo, and the done one in Done
- **J2 Sort out the week's one-offs - mobile**: J1 on a phone, with the same data and the same steps, except:
  - **J2-1** the page (ST-1): the title bar reads **2 total · 0 this week**
  - **J2-2** add a one-off with the title bar's **+** (A7), and pick Squeeze In in the form: a toast says it was added to Squeeze In
  - **J2-3** track Schedule's first one-off (A2, A4) from the sheet its card opens: its card shows **★**, and the title bar reads **3 total · 1 this week**
  - **J2-4** open the board: the done one-off is in today's list, since a phone has no Done column (`design/specs/board.md › COL-6`)
- **J3 No plan yet - desktop**, with one one-off and no plan:
  - **J3-1** the page (ST-2): the hint bar says there is no active plan
  - **J3-2** open the one-off's choices (A2): **Todo** can't be pressed
  - **J3-3** mark it done (A5): its card is gone, and the toast reads **Marked done** alone
  - **J3-4** start a plan (A9): the plan page opens
- **J4 No plan yet - mobile**: J3 on a phone, with the same data and the same steps, except:
  - **J4-1** open the one-off's choices (A2): they open in a sheet
